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
    public class OrdersController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IHubContext<CourierHub> _hubContext;

        public OrdersController(AppDbContext context, IHubContext<CourierHub> hubContext)
        {
            _context = context;
            _hubContext = hubContext;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Order>>> GetOrders()
        {
            // Include ile kurye bilgilerini de çekiyoruz
            return await _context.Orders.Include(o => o.Courier).ToListAsync();
        }

        [HttpPost]
        public async Task<ActionResult<Order>> CreateOrder(Order order)
        {
            order.CreatedAt = DateTime.Now;
            // React tarafındaki istatistiklerle uyumlu olması için:
            order.Status = "Hazırlanıyor";
            _context.Orders.Add(order);
            await _context.SaveChangesAsync();

            return Ok(order);
        }

       

        [HttpPut("{orderId}/complete")]
        public async Task<IActionResult> CompleteOrder(int orderId)
        {
            var order = await _context.Orders.Include(o => o.Courier).FirstOrDefaultAsync(o => o.Id == orderId);
            if (order == null) return NotFound();

            order.Status = "Teslim Edildi";

            if (order.Courier != null)
            {
                order.Courier.CurrentStatus = "Boşta"; // Kuryeyi tekrar boşa çıkar
            }

            await _context.SaveChangesAsync();

            // SignalR: Admin ve Mobildeki çizgileri silmek için haber ver
            await _hubContext.Clients.All.SendAsync("OrderCompleted", orderId, order.CourierId);

            return Ok(new { Message = "Sipariş teslim edildi ve kurye boşa çıktı." });
        }

        // Sipariş Silme
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteOrder(int id)
        {
            var order = await _context.Orders.FindAsync(id);
            if (order == null) return NotFound();
            _context.Orders.Remove(order);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        // Siparişi Kuryeye Atama ve Durumu Güncelleme
        [HttpPut("{orderId}/assign/{courierId}")]
        public async Task<IActionResult> AssignCourier(int orderId, int courierId)
        {
            var order = await _context.Orders.FindAsync(orderId);
            if (order == null) return NotFound();

            order.CourierId = courierId;
            order.Status = "Teklif Edildi"; // Durum değişti
            await _context.SaveChangesAsync();

            // SignalR: Sadece ilgili kuryeye bildirim gönder
            await _hubContext.Clients.All.SendAsync("OrderOffered", orderId, courierId, order.CustomerName, order.DeliveryAddress);

            return Ok(order);
        }

        
        [HttpPut("{orderId}/respond/{response}")] // URL yapısı: api/Orders/1/respond/accepted
        public async Task<IActionResult> RespondOrder(int orderId, string response)
        {
            var order = await _context.Orders.FindAsync(orderId);
            if (order == null) return NotFound();

            if (response == "accepted")
            {
                order.Status = "Kuryede";
            }
            else
            {
                order.Status = "Hazırlanıyor";
                order.CourierId = null; // Reddedilirse kurye bağını kopar
            }

            await _context.SaveChangesAsync();

            // HEMEN BURADA: Kuryeye koordinatları tekrar gönder (Rota çizimi için)
            if (response == "accepted")
            {
                await _hubContext.Clients.All.SendAsync("OrderAssigned", orderId, order.CourierId, order.Latitude, order.Longitude);
            }

            // Admin paneline yanıtı bildir
            await _hubContext.Clients.All.SendAsync("OrderResponseReceived", orderId, response);

            return Ok();
        }


    }
}