namespace CourierTrackingAPI.Models
{
    public class Order
    {
        public int Id { get; set; }
        public string CustomerName { get; set; } = string.Empty;
        public string DeliveryAddress { get; set; } = string.Empty;

        // Mersin koordinatları için Decimal kullanıyoruz
        public decimal Latitude { get; set; }
        public decimal Longitude { get; set; }

        public string Status { get; set; } = "Pending"; // Pending, Assigned, OutForDelivery, Delivered
        public DateTime CreatedAt { get; set; } = DateTime.Now;

        // Kurye ile ilişki (Opsiyonel olabilir, başta null olabilir)
        public int? CourierId { get; set; }
        public Courier? Courier { get; set; }
    }
}
