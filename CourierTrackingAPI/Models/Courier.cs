namespace CourierTrackingAPI.Models
{
    public class Courier
    {
        public int Id { get; set; }
        public string FullName { get; set; } = string.Empty;
        public string PhoneNumber { get; set; } = string.Empty;
        public string VehiclePlate { get; set; } = string.Empty;
        public bool IsOnline { get; set; } 
        public string CurrentStatus { get; set; } = "Available"; 
    }
}
