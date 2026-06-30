using CourierTrackingAPI.Data;
using CourierTrackingAPI.Hubs;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// 1. Servisleri Kaydet
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddSignalR();

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

// CORS Politikasýný TANIMLA
builder.Services.AddCors(options =>
{
    options.AddPolicy("NgrokPolicy", policy =>
    {
        policy.AllowAnyHeader()
              .AllowAnyMethod()
              .SetIsOriginAllowed(origin => true) // Önemli: Ngrok için þart
              .AllowCredentials();
    });
});

var app = builder.Build();

// 2. Middleware Sýralamasý (Kritik)
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// Ngrok tüneli için HTTPS yönlendirmesini KAPALI tutuyoruz
// app.UseHttpsRedirection(); 

app.UseRouting();

// CORS Politikasýný KULLAN (Tanýmlanan isimle ayný olmalý!)
app.UseCors("NgrokPolicy");

app.UseAuthorization();

app.MapControllers();
app.MapHub<CourierHub>("/courierHub");

app.Run();