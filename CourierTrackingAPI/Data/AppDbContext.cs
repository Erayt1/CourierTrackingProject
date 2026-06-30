using Microsoft.EntityFrameworkCore;
using CourierTrackingAPI.Models;

namespace CourierTrackingAPI.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

        public DbSet<Order> Orders { get; set; }
        public DbSet<Courier> Couriers { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // Mersin koordinat hassasiyeti için decimal ayarı
            modelBuilder.Entity<Order>().Property(o => o.Latitude).HasPrecision(18, 6);
            modelBuilder.Entity<Order>().Property(o => o.Longitude).HasPrecision(18, 6);
        }
    }
}