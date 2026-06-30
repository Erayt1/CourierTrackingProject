using Microsoft.AspNetCore.SignalR;

namespace CourierTrackingAPI.Hubs
{
    public class CourierHub : Hub
    {
        // Kurye bu metodu tetikleyecek
        public async Task SendLocation(int courierId, double lat, double lng)
        {
            // Gelen veriyi "ReceiveLocation" başlığıyla tüm dinleyicilere (React'a) gönder
            await Clients.All.SendAsync("ReceiveLocation", courierId, lat, lng);

            // Debug için terminale yazdır
            Console.WriteLine($"[SignalR] Kurye {courierId} hareket etti: {lat}, {lng}");
        }

        public async Task SendProgress(int courierId, string duration, string distance)
        {
            // Admin paneline kuryenin kalan süresini ve mesafesini fırlat
            await Clients.All.SendAsync("ReceiveProgress", courierId, duration, distance);
        }
    }
}