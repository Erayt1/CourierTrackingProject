import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Dimensions,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ActivityIndicator,
} from "react-native";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import MapViewDirections from "react-native-maps-directions";
import {
  HubConnection,
  HubConnectionBuilder,
  HttpTransportType,
} from "@microsoft/signalr";
import * as Location from "expo-location";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Navigation } from "lucide-react-native";

const { width, height } = Dimensions.get("window");

export default function Index() {
  const [user, setUser] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true); // Yükleme durumu hatayı önler
  const [isLoginView, setIsLoginView] = useState(true);

  // Form State'leri
  const [fullName, setFullName] = useState("");
  const [plate, setPlate] = useState("");

  // Harita ve Sistem State'leri
  const [origin, setOrigin] = useState<any>(null);
  const [destination, setDestination] = useState<any>(null);
  const [connection, setConnection] = useState<HubConnection | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<any>(null);
  const [activeOrder, setActiveOrder] = useState<any>(null);

  // Navigasyon State'leri
  const [nextStep, setNextStep] = useState("Rota bekleniyor...");
  const [distance, setDistance] = useState("");

  const locationWatcher = useRef<Location.LocationSubscription | null>(null);
  const mapRef = useRef<MapView>(null);

  const BASE_URL = "http://192.168.1.6:7129";
  const GOOGLE_API_KEY = "AIzaSyCV9MBYXJPyWFn1g0vlNmuzas7_7I3OiBY";

  useEffect(() => {
    checkUser();
    return () => {
      if (connection) connection.stop();
      if (locationWatcher.current) locationWatcher.current.remove();
    };
  }, []);

  const checkUser = async () => {
    try {
      const savedUser = await AsyncStorage.getItem("user");
      if (savedUser) {
        const parsedUser = JSON.parse(savedUser);
        setUser(parsedUser);
        initSignalR(parsedUser.id);
      }
    } catch (e) {
      console.log("Hata:", e);
    } finally {
      setIsLoading(false);
    }
  };

  const initSignalR = (courierId: number) => {
    const conn = new HubConnectionBuilder()
      .withUrl(`${BASE_URL}/courierHub`, {
        skipNegotiation: true,
        transport: HttpTransportType.WebSockets,
      })
      .withAutomaticReconnect()
      .build();

    conn
      .start()
      .then(() => setConnection(conn))
      .catch((e) => console.log("SignalR Hatası: ", e));

    conn.on("OrderOffered", (orderId, targetId, customer, address) => {
      if (targetId === courierId) {
        setPendingOrder({ orderId, customer, address });
      }
    });

    conn.on("OrderAssigned", (orderId, targetId, lat, lng) => {
      if (targetId === courierId) {
        setDestination({
          latitude: parseFloat(lat),
          longitude: parseFloat(lng),
        });
        setActiveOrder(orderId);
      }
    });

    conn.on("OrderCompleted", () => {
      setDestination(null);
      setActiveOrder(null);
      setNextStep("Yeni görev bekleniyor...");
      setDistance("");
    });
  };

  const handleAuth = async () => {
    if (!fullName || !plate) return Alert.alert("Hata", "Eksik bilgi!");
    const endpoint = isLoginView ? "login" : "register";
    try {
      const response = await fetch(`${BASE_URL}/api/Couriers/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, vehiclePlate: plate }),
      });

      if (response.ok) {
        const data = await response.json();
        await AsyncStorage.setItem("user", JSON.stringify(data));
        setUser(data);
        initSignalR(data.id);
      } else {
        const err = await response.text();
        Alert.alert("Hata", err);
      }
    } catch (e) {
      Alert.alert("Hata", "Sunucu hatası.");
    }
  };

  const respondOrder = async (response: "accepted" | "rejected") => {
    try {
      const res = await fetch(
        `${BASE_URL}/api/Orders/${pendingOrder.orderId}/respond/${response}`,
        {
          method: "PUT",
        },
      );
      if (res.ok) setPendingOrder(null);
    } catch (e) {
      Alert.alert("Hata", "Yanıt gönderilemedi.");
    }
  };

  const completeOrder = async () => {
    if (!activeOrder) return;
    try {
      const res = await fetch(
        `${BASE_URL}/api/Orders/${activeOrder}/complete`,
        {
          method: "PUT",
        },
      );
      if (res.ok) {
        setDestination(null);
        setActiveOrder(null);
        Alert.alert("BAŞARILI", "Sipariş teslim edildi.");
      }
    } catch (e) {
      Alert.alert("Hata", "İşlem tamamlanamadı.");
    }
  };

  const toggleDuty = async (status: boolean) => {
    try {
      const response = await fetch(
        `${BASE_URL}/api/Couriers/${user?.id}/status`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(status),
        },
      );
      if (response.ok) {
        status ? await startTracking() : stopTracking();
      }
    } catch (e) {
      Alert.alert("Hata", "Bağlantı sorunu.");
    }
  };

  const startTracking = async () => {
    let { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return Alert.alert("Hata", "İzin gerekli.");
    setIsTracking(true);
    locationWatcher.current = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 2000,
        distanceInterval: 1,
      },
      (loc) => {
        const coords = {
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        };
        setOrigin(coords);
        if (connection?.state === "Connected" && user?.id) {
          connection.invoke(
            "SendLocation",
            user.id,
            coords.latitude,
            coords.longitude,
          );
        }
      },
    );
  };

  const stopTracking = () => {
    setIsTracking(false);
    if (locationWatcher.current) {
      locationWatcher.current.remove();
      locationWatcher.current = null;
    }
    setOrigin(null);
    setDestination(null);
  };

  const logout = async () => {
    if (isTracking) await toggleDuty(false);
    await AsyncStorage.removeItem("user");
    setUser(null);
    if (connection) connection.stop();
  };

  // Yükleme sırasında boş dönerek null hatasını engelle
  if (isLoading) {
    return (
      <View style={[styles.authContainer, { backgroundColor: "#fff" }]}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  // Giriş/Kayıt Ekranı
  if (!user) {
    return (
      <View style={styles.authContainer}>
        <View style={styles.authCard}>
          <Text style={styles.authTitle}>
            {isLoginView ? "Mersin Jet Giriş" : "Mersin Jet Kayıt"}
          </Text>
          <TextInput
            style={styles.input}
            placeholder="Ad Soyad"
            value={fullName}
            onChangeText={setFullName}
          />
          <TextInput
            style={styles.input}
            placeholder="Plaka"
            value={plate}
            onChangeText={setPlate}
            autoCapitalize="characters"
          />
          <TouchableOpacity style={styles.authBtn} onPress={handleAuth}>
            <Text style={styles.btnText}>
              {isLoginView ? "GİRİŞ YAP" : "KAYIT OL"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setIsLoginView(!isLoginView)}>
            <Text style={styles.toggleText}>
              {isLoginView ? "Hesabınız yok mu? Kayıt olun" : "Giriş yapın"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        showsUserLocation
        initialRegion={{
          latitude: 36.8121,
          longitude: 34.6415,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
      >
        {destination && (
          <Marker coordinate={destination} title="Hedef" pinColor="red" />
        )}
        {origin && destination && (
          <MapViewDirections
            origin={origin}
            destination={destination}
            apikey={GOOGLE_API_KEY}
            strokeWidth={5}
            strokeColor="#2563eb"
            language="tr"
            onReady={(res) => {
              setDistance(res.distance.toFixed(1) + " km");
              if (res.legs[0]?.steps.length > 0) {
                const instruction =
                  res.legs[0].steps[0].html_instructions.replace(
                    /<[^>]*>?/gm,
                    "",
                  );
                setNextStep(instruction);
              }
              if (connection?.state === "Connected" && user?.id) {
                connection.invoke(
                  "SendProgress",
                  user.id,
                  `${Math.round(res.duration)} dk`,
                  `${res.distance.toFixed(1)} km`,
                );
              }
              mapRef.current?.fitToCoordinates(res.coordinates, {
                edgePadding: { top: 200, right: 50, bottom: 50, left: 50 },
              });
            }}
          />
        )}
      </MapView>

      {destination && (
        <View style={styles.navInstructionPanel}>
          <View style={styles.directionIconBox}>
            <Navigation color="white" size={26} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.distanceText}>{distance} kaldı</Text>
            <Text style={styles.instructionText} numberOfLines={2}>
              {nextStep}
            </Text>
          </View>
        </View>
      )}

      {pendingOrder && (
        <View style={styles.modalOverlay}>
          <View style={styles.orderModal}>
            <Text style={styles.modalTitle}>YENİ TEKLİF!</Text>
            <Text style={styles.modalText}>{pendingOrder.customer}</Text>
            <Text style={styles.modalSubText}>{pendingOrder.address}</Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: "#ef4444" }]}
                onPress={() => respondOrder("rejected")}
              >
                <Text style={styles.btnText}>RED</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: "#10b981" }]}
                onPress={() => respondOrder("accepted")}
              >
                <Text style={styles.btnText}>KABUL</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      <View style={styles.overlay}>
        <View style={styles.card}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              marginBottom: 10,
            }}
          >
            <Text style={styles.welcomeText}>Kurye: {user?.fullName}</Text>
            <TouchableOpacity onPress={logout}>
              <Text style={{ color: "#ef4444", fontWeight: "bold" }}>
                Çıkış
              </Text>
            </TouchableOpacity>
          </View>
          {!isTracking ? (
            <TouchableOpacity
              style={styles.startBtn}
              onPress={() => toggleDuty(true)}
            >
              <Text style={styles.btnText}>MESAİYİ BAŞLAT</Text>
            </TouchableOpacity>
          ) : (
            <View>
              <Text style={styles.onlineStatus}>
                ● Aktif ({user?.vehiclePlate})
              </Text>
              {destination && (
                <TouchableOpacity
                  style={[
                    styles.startBtn,
                    { backgroundColor: "#10b981", marginTop: 10 },
                  ]}
                  onPress={completeOrder}
                >
                  <Text style={styles.btnText}>TESLİM EDİLDİ</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[
                  styles.startBtn,
                  { backgroundColor: "#ef4444", marginTop: 10 },
                ]}
                onPress={() => toggleDuty(false)}
              >
                <Text style={styles.btnText}>MESAİYİ BİTİR</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { width: "100%", height: "100%" },
  authContainer: {
    flex: 1,
    backgroundColor: "#f8fafc",
    justifyContent: "center",
    alignItems: "center",
  },
  authCard: {
    width: "85%",
    backgroundColor: "white",
    padding: 30,
    borderRadius: 24,
    elevation: 15,
  },
  authTitle: {
    fontSize: 26,
    fontWeight: "bold",
    marginBottom: 25,
    textAlign: "center",
    color: "#1e293b",
  },
  input: {
    backgroundColor: "#f1f5f9",
    padding: 16,
    borderRadius: 12,
    marginBottom: 15,
    fontSize: 16,
    color: "#1e293b",
  },
  authBtn: {
    backgroundColor: "#2563eb",
    padding: 18,
    borderRadius: 12,
    alignItems: "center",
  },
  btnText: { color: "white", fontWeight: "bold", fontSize: 16 },
  toggleText: {
    marginTop: 20,
    textAlign: "center",
    color: "#64748b",
    fontWeight: "500",
  },
  navInstructionPanel: {
    position: "absolute",
    top: 50,
    width: "92%",
    alignSelf: "center",
    backgroundColor: "#1e293b",
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    elevation: 10,
    zIndex: 100,
  },
  directionIconBox: {
    backgroundColor: "#2563eb",
    padding: 10,
    borderRadius: 12,
    marginRight: 15,
  },
  distanceText: {
    color: "#38bdf8",
    fontWeight: "800",
    fontSize: 13,
    textTransform: "uppercase",
  },
  instructionText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
    marginTop: 2,
  },
  overlay: {
    position: "absolute",
    bottom: 35,
    width: "100%",
    alignItems: "center",
  },
  card: {
    backgroundColor: "white",
    width: "92%",
    padding: 22,
    borderRadius: 24,
    elevation: 10,
  },
  startBtn: {
    backgroundColor: "#2563eb",
    padding: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  onlineStatus: {
    textAlign: "center",
    color: "#10b981",
    fontWeight: "bold",
    marginBottom: 5,
  },
  modalOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
  },
  orderModal: {
    width: "85%",
    backgroundColor: "white",
    padding: 25,
    borderRadius: 20,
    alignItems: "center",
  },
  modalTitle: { fontSize: 20, fontWeight: "bold", marginBottom: 15 },
  modalText: { fontSize: 16, fontWeight: "600" },
  modalSubText: { color: "#64748b", marginVertical: 10, textAlign: "center" },
  modalButtons: { flexDirection: "row", marginTop: 20, gap: 15 },
  modalBtn: { flex: 1, padding: 15, borderRadius: 12, alignItems: "center" },
  welcomeText: { fontSize: 16, fontWeight: "bold", color: "#1e293b" },
});
