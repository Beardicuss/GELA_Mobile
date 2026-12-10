package ge.softcurse.gela.mobile

import android.content.Context
import android.net.wifi.WifiManager
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.SocketTimeoutException
import org.json.JSONObject

class WakeOnLanModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "WakeOnLan"

  @ReactMethod
  fun sendMagicPacket(macAddress: String, promise: Promise) {
    Thread {
      try {
        val mac = parseMacAddress(macAddress)
        val packet = ByteArray(6 + 16 * mac.size) { 0xFF.toByte() }
        repeat(16) { index -> mac.copyInto(packet, 6 + index * mac.size) }

        DatagramSocket().use { socket ->
          socket.broadcast = true
          broadcastAddresses().forEach { address ->
            repeat(3) {
              socket.send(DatagramPacket(packet, packet.size, address, 9))
              Thread.sleep(100)
            }
          }
        }
        promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("WAKE_ON_LAN_FAILED", error.message, error)
      }
    }.start()
  }

  @ReactMethod
  fun discoverGela(timeoutMillis: Int, promise: Promise) {
    Thread {
      try {
        val timeout = timeoutMillis.coerceIn(250, 5_000)
        val request = "GELA_DISCOVER_V1".toByteArray(Charsets.US_ASCII)
        val found = linkedMapOf<String, JSONObject>()
        DatagramSocket().use { socket ->
          socket.broadcast = true
          socket.soTimeout = 150
          broadcastAddresses().forEach { address ->
            socket.send(DatagramPacket(request, request.size, address, 8766))
          }
          val deadline = System.currentTimeMillis() + timeout
          while (System.currentTimeMillis() < deadline) {
            val bytes = ByteArray(2_048)
            val response = DatagramPacket(bytes, bytes.size)
            try {
              socket.receive(response)
              val payload = JSONObject(String(response.data, 0, response.length, Charsets.UTF_8))
              if (
                payload.optString("service") == "gela-pc-bridge" &&
                payload.optInt("protocolVersion") == 1 &&
                payload.optString("bridgeId").isNotBlank()
              ) {
                payload.put("address", response.address.hostAddress)
                found[payload.getString("bridgeId")] = payload
              }
            } catch (_: SocketTimeoutException) {
              continue
            }
          }
        }
        val result = Arguments.createArray()
        found.values.forEach { item ->
          val map = Arguments.createMap()
          map.putString("bridgeId", item.getString("bridgeId"))
          map.putString("computerName", item.optString("computerName", "Windows PC"))
          map.putString("address", item.getString("address"))
          map.putInt("port", item.optInt("port", 8765))
          result.pushMap(map)
        }
        promise.resolve(result)
      } catch (error: Exception) {
        promise.reject("GELA_DISCOVERY_FAILED", error.message, error)
      }
    }.start()
  }

  private fun parseMacAddress(value: String): ByteArray {
    val parts = value.trim().split('-', ':')
    require(parts.size == 6 && parts.all { it.matches(Regex("[0-9A-Fa-f]{2}")) }) {
      "Invalid Wake-on-LAN address."
    }
    return parts.map { it.toInt(16).toByte() }.toByteArray()
  }

  private fun broadcastAddresses(): Set<InetAddress> {
    val addresses = mutableSetOf(InetAddress.getByName("255.255.255.255"))
    val wifi = reactApplicationContext.applicationContext
      .getSystemService(Context.WIFI_SERVICE) as? WifiManager
    val dhcp = wifi?.dhcpInfo
    if (dhcp != null && dhcp.netmask != 0) {
      val broadcast = (dhcp.ipAddress and dhcp.netmask) or dhcp.netmask.inv()
      val bytes = ByteArray(4) { index -> ((broadcast shr (index * 8)) and 0xFF).toByte() }
      addresses.add(InetAddress.getByAddress(bytes))
    }
    return addresses
  }
}
