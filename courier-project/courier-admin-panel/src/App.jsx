import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { HubConnectionBuilder, HttpTransportType } from "@microsoft/signalr";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
} from "react-leaflet";
import L from "leaflet";
import {
  Package,
  Navigation,
  Activity,
  CheckCircle,
  Clock,
  UserPlus,
  Trash2,
  MapPin,
  AlertCircle,
} from "lucide-react";
import "leaflet/dist/leaflet.css";
import "./App.css";

// İkon Ayarları
const courierIcon = L.icon({
  iconUrl: "https://cdn-icons-png.flaticon.com/512/3195/3195884.png",
  iconSize: [35, 35],
  iconAnchor: [17, 35],
});

const orderIcon = L.icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

function App() {
  const [couriers, setCouriers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [activeTab, setActiveTab] = useState("map");
  const [selectedCourierId, setSelectedCourierId] = useState(null);

  const [newCourier, setNewCourier] = useState({
    fullName: "",
    vehiclePlate: "",
  });
  const [newOrder, setNewOrder] = useState({
    customerName: "",
    deliveryAddress: "",
  });

  const connectionRef = useRef(null);
  const BASE_URL = "http://localhost:7129";
  const API_URL = `${BASE_URL}/api`;
  const GOOGLE_API_KEY = "AIzaSyCV9MBYXJPyWFn1g0vlNmuzas7_7I3OiBY";

  useEffect(() => {
    fetchData();
    if (!connectionRef.current) {
      const connection = new HubConnectionBuilder()
        .withUrl(`${BASE_URL}/courierHub`, {
          skipNegotiation: true,
          transport: HttpTransportType.WebSockets,
        })
        .withAutomaticReconnect()
        .build();

      connection.on("ReceiveLocation", (id, lat, lng) => {
        setCouriers((prev) =>
          prev.map((c) =>
            c.id === id
              ? { ...c, latitude: lat, longitude: lng, isOnline: true }
              : c,
          ),
        );
      });

      connection.on("CourierStatusChanged", (id, isOnline) => {
        setCouriers((prev) =>
          prev.map((c) => (c.id === id ? { ...c, isOnline: isOnline } : c)),
        );
      });

      connection.on("OrderResponseReceived", (orderId, response) => {
        fetchData();
        const msg =
          response === "accepted"
            ? "Sipariş kabul edildi!"
            : "Sipariş reddedildi!";
        alert(`Sipariş No ${orderId}: ${msg}`);
      });

      connection.on("OrderAssigned", () => fetchData());
      connection.on("OrderCompleted", () => {
        setSelectedCourierId(null);
        fetchData();
      });

      connection
        .start()
        .then(() => {
          connectionRef.current = connection;
        })
        .catch((e) => console.error(e));
    }
    return () => {
      if (connectionRef.current) connectionRef.current.stop();
    };
  }, []);

  const fetchData = async () => {
    try {
      const cRes = await axios.get(`${API_URL}/Couriers`);
      const oRes = await axios.get(`${API_URL}/Orders`);
      setCouriers(Array.isArray(cRes.data) ? cRes.data : []);
      setOrders(Array.isArray(oRes.data) ? oRes.data : []);
    } catch (err) {
      console.error(err);
    }
  };

  const addOrder = async (e) => {
    e.preventDefault();
    try {
      const addressEncoded = encodeURIComponent(newOrder.deliveryAddress);
      const geocodeUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${addressEncoded}&key=${GOOGLE_API_KEY}`;
      const geoRes = await axios.get(geocodeUrl);

      if (geoRes.data.status === "OK") {
        const { lat, lng } = geoRes.data.results[0].geometry.location;
        await axios.post(`${API_URL}/Orders`, {
          customerName: newOrder.customerName,
          deliveryAddress: newOrder.deliveryAddress,
          latitude: lat,
          longitude: lng,
          status: "Hazırlanıyor",
        });
        setNewOrder({ customerName: "", deliveryAddress: "" });
        fetchData();
        alert("Sipariş Akıllı Konumlandırma İle Eklendi!");
      } else {
        alert("Adres bulunamadı!");
      }
    } catch (error) {
      console.error(error);
    }
  };

  const addCourier = async (e) => {
    e.preventDefault();
    await axios.post(`${API_URL}/Couriers`, { ...newCourier, isOnline: false });
    setNewCourier({ fullName: "", vehiclePlate: "" });
    fetchData();
  };

  const assignCourier = async (orderId, courierId) => {
    await axios.put(`${API_URL}/Orders/${orderId}/assign/${courierId}`);
    fetchData();
  };

  const deleteCourier = async (id) => {
    if (window.confirm("Kuryeyi silmek istediğinize emin misiniz?")) {
      await axios.delete(`${API_URL}/Couriers/${id}`);
      fetchData();
    }
  };

  const deleteOrder = async (id) => {
    if (window.confirm("Siparişi silmek istediğinize emin misiniz?")) {
      await axios.delete(`${API_URL}/Orders/${id}`);
      fetchData();
    }
  };

  return (
    <div className="dashboard">
      <nav className="side-nav">
        <div className="logo">🚀 MERSİN JET</div>
        <button
          onClick={() => setActiveTab("map")}
          className={activeTab === "map" ? "active" : ""}
        >
          <Navigation size={20} /> Harita
        </button>
        <button
          onClick={() => setActiveTab("couriers")}
          className={activeTab === "couriers" ? "active" : ""}
        >
          <Activity size={20} /> Kurye Paneli
        </button>
        <button
          onClick={() => setActiveTab("orders")}
          className={activeTab === "orders" ? "active" : ""}
        >
          <Package size={20} /> Sipariş Paneli
        </button>
      </nav>

      <main className="content">
        <header className="stats-bar">
          <div className="stat-card">
            <Activity color="#2ecc71" />
            <div>
              <span>Aktif Kurye</span>
              <strong>{couriers.filter((c) => c.isOnline).length}</strong>
            </div>
          </div>
          <div className="stat-card">
            <Clock color="#f1c40f" />
            <div>
              <span>Bekleyen</span>
              <strong>
                {orders.filter((o) => o.status === "Hazırlanıyor").length}
              </strong>
            </div>
          </div>
          <div className="stat-card">
            <CheckCircle color="#3498db" />
            <div>
              <span>Tamamlanan</span>
              <strong>
                {orders.filter((o) => o.status === "Teslim Edildi").length}
              </strong>
            </div>
          </div>
        </header>

        <section className="view-area">
          {activeTab === "map" ? (
            <MapContainer
              center={[36.8121, 34.6415]}
              zoom={13}
              style={{ height: "100%", width: "100%" }}
            >
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              {couriers.map(
                (c) =>
                  parseFloat(c.latitude) > 0 && (
                    <Marker
                      key={c.id}
                      position={[c.latitude, c.longitude]}
                      icon={courierIcon}
                      eventHandlers={{
                        click: () => setSelectedCourierId(c.id),
                      }}
                    >
                      <Popup>
                        <b>{c.fullName}</b>
                        <br />
                        {c.vehiclePlate}
                      </Popup>
                    </Marker>
                  ),
              )}
              {orders
                .filter((o) => o.status !== "Teslim Edildi")
                .map((o) => (
                  <Marker
                    key={o.id}
                    position={[o.latitude, o.longitude]}
                    icon={orderIcon}
                  />
                ))}
              {orders
                .filter((o) => o.status === "Kuryede")
                .map((order) => {
                  const courier = couriers.find(
                    (cr) => cr.id === order.courierId,
                  );
                  const cLat = courier?.latitude
                    ? parseFloat(courier.latitude)
                    : null;
                  const cLng = courier?.longitude
                    ? parseFloat(courier.longitude)
                    : null;
                  return (
                    cLat &&
                    cLng && (
                      <Polyline
                        key={order.id}
                        positions={[
                          [cLat, cLng],
                          [order.latitude, order.longitude],
                        ]}
                        color="#2563eb"
                        dashArray="10, 10"
                        weight={3}
                      />
                    )
                  );
                })}
            </MapContainer>
          ) : activeTab === "couriers" ? (
            <div className="admin-container">
              <div className="glass-card">
                <div className="card-header">
                  <h3>
                    <Activity size={24} /> Kurye Yönetimi
                  </h3>
                  <p>
                    Sistem kuryelerini ekleyin ve canlı durumlarını izleyin.
                  </p>
                </div>
                <form className="modern-form" onSubmit={addCourier}>
                  <div className="input-group">
                    <input
                      placeholder="Ad Soyad"
                      value={newCourier.fullName}
                      onChange={(e) =>
                        setNewCourier({
                          ...newCourier,
                          fullName: e.target.value,
                        })
                      }
                      required
                    />
                    <input
                      placeholder="Plaka"
                      value={newCourier.vehiclePlate}
                      onChange={(e) =>
                        setNewCourier({
                          ...newCourier,
                          vehiclePlate: e.target.value,
                        })
                      }
                      required
                    />
                    <button type="submit" className="btn-primary">
                      <UserPlus size={18} /> Kurye Ekle
                    </button>
                  </div>
                </form>
                <div className="table-wrapper">
                  <table className="modern-table">
                    <thead>
                      <tr>
                        <th>Kurye Bilgisi</th>
                        <th>Plaka</th>
                        <th>Durum</th>
                        <th style={{ textAlign: "right" }}>İşlem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {couriers.map((c) => (
                        <tr key={c.id}>
                          <td className="font-bold">{c.fullName}</td>
                          <td>
                            <span className="plate-badge">
                              {c.vehiclePlate}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`status-pill ${c.isOnline ? "online" : "offline"}`}
                            >
                              {c.isOnline ? "Aktif" : "Pasif"}
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <button
                              className="btn-icon-delete"
                              onClick={() => deleteCourier(c.id)}
                            >
                              <Trash2 size={18} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="admin-container">
              <div className="glass-card">
                <div className="card-header">
                  <h3>
                    <Package size={24} /> Sipariş Paneli
                  </h3>
                  <p>Adrese dayalı akıllı sipariş oluşturma ve atama.</p>
                </div>
                <form className="modern-form" onSubmit={addOrder}>
                  <div className="input-group">
                    <input
                      placeholder="Müşteri Adı"
                      value={newOrder.customerName}
                      onChange={(e) =>
                        setNewOrder({
                          ...newOrder,
                          customerName: e.target.value,
                        })
                      }
                      required
                    />
                    <input
                      placeholder="Teslimat Adresi"
                      value={newOrder.deliveryAddress}
                      onChange={(e) =>
                        setNewOrder({
                          ...newOrder,
                          deliveryAddress: e.target.value,
                        })
                      }
                      required
                    />
                    <button type="submit" className="btn-primary">
                      <Package size={18} /> Sipariş Oluştur
                    </button>
                  </div>
                </form>
                <div className="table-wrapper">
                  <table className="modern-table">
                    <thead>
                      <tr>
                        <th>Müşteri</th>
                        <th>Adres</th>
                        <th>Durum</th>
                        <th>Kurye Atama</th>
                        <th style={{ textAlign: "right" }}>İşlem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => (
                        <tr key={o.id}>
                          <td className="font-bold">{o.customerName}</td>
                          <td className="text-muted">{o.deliveryAddress}</td>
                          <td>
                            <span
                              className={`status-badge-modern ${o.status.replace(/\s+/g, "-").toLowerCase()}`}
                            >
                              {o.status}
                            </span>
                          </td>
                          <td>
                            {o.status === "Hazırlanıyor" ? (
                              <select
                                className="modern-select"
                                onChange={(e) =>
                                  assignCourier(o.id, e.target.value)
                                }
                                defaultValue=""
                              >
                                <option value="" disabled>
                                  Kurye Seç
                                </option>
                                {couriers
                                  .filter((c) => c.isOnline)
                                  .map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.fullName}
                                    </option>
                                  ))}
                              </select>
                            ) : (
                              <div className="assigned-courier">
                                <Navigation size={14} />{" "}
                                {couriers.find((c) => c.id === o.courierId)
                                  ?.fullName || "-"}
                              </div>
                            )}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <button
                              className="btn-icon-delete"
                              onClick={() => deleteOrder(o.id)}
                            >
                              <Trash2 size={18} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
export default App;
