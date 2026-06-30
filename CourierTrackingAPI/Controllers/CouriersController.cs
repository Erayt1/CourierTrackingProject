using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CourierTrackingAPI.Models;
using CourierTrackingAPI.Data;
using Microsoft.AspNetCore.SignalR;
using CourierTrackingAPI.Hubs;

namespace CourierTrackingAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class CouriersController : ControllerBase
    {
        private readonly AppDbContext _context;
        
        private readonly IHubContext<CourierHub> _hubContext;

        public CouriersController(AppDbContext context, IHubContext<CourierHub> hubContext)
        {
            _context = context;
            _hubContext = hubContext;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Courier>>> GetCouriers()
        {
            return await _context.Couriers.ToListAsync();
        }

        [HttpPost]
        public async Task<ActionResult<Courier>> CreateCourier(Courier courier)
        {
            _context.Couriers.Add(courier);
            await _context.SaveChangesAsync();
            return Ok(courier);
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteCourier(int id)
        {
            var courier = await _context.Couriers.FindAsync(id);
            if (courier == null) return NotFound();
            _context.Couriers.Remove(courier);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        // Giriş Yapma (Login)
        [HttpPost("login")]
        public async Task<ActionResult<Courier>> Login([FromBody] Courier loginData)
        {
            var courier = await _context.Couriers
                .FirstOrDefaultAsync(c => c.FullName == loginData.FullName && c.VehiclePlate == loginData.VehiclePlate);

            if (courier == null) return Unauthorized("Hatalı ad soyad veya plaka!");

            courier.IsOnline = true;
            await _context.SaveChangesAsync();
            return Ok(courier);
        }

        // Kayıt Olma (Register)
        [HttpPost("register")]
        public async Task<ActionResult<Courier>> Register([FromBody] Courier courier)
        {
            if (await _context.Couriers.AnyAsync(c => c.VehiclePlate == courier.VehiclePlate))
                return BadRequest("Bu plaka zaten kayıtlı!");

            courier.IsOnline = false;
            _context.Couriers.Add(courier);
            await _context.SaveChangesAsync();
            return Ok(courier);
        }

        [HttpPut("{id}/status")]
        public async Task<IActionResult> UpdateStatus(int id, [FromBody] bool isOnline)
        {
            var courier = await _context.Couriers.FindAsync(id);
            if (courier == null) return NotFound();

            courier.IsOnline = isOnline;
            await _context.SaveChangesAsync();

            // SignalR ile Admin paneline durumun değiştiğini bildir
            await _hubContext.Clients.All.SendAsync("CourierStatusChanged", id, isOnline);

            return Ok(new { status = isOnline });
        }
    }
}