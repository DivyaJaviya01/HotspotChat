package com.hotspotchatmobile

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Promise
import java.lang.Exception

class WebSocketServerModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private var server: LocalWebSocketServer? = null

    override fun getName(): String {
        return "WebSocketServerModule"
    }

    @ReactMethod
    fun startServer(port: Int, promise: Promise) {
        try {
            if (server != null) {
                promise.resolve("Server already running")
                return
            }
            server = LocalWebSocketServer(port, reactContext)
            server?.isReuseAddr = true
            server?.start()
            promise.resolve("Server started on port $port")
        } catch (e: Exception) {
            promise.reject("START_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopServer(promise: Promise) {
        try {
            if (server == null) {
                promise.resolve("Server not running")
                return
            }
            server?.stop()
            server = null
            promise.resolve("Server stopped")
        } catch (e: Exception) {
            promise.reject("STOP_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun sendToClient(connectionId: String, message: String, promise: Promise) {
        try {
            val conn = server?.connectionsMap?.get(connectionId)
            if (conn != null && conn.isOpen) {
                conn.send(message)
                promise.resolve(true)
            } else {
                promise.reject("SEND_ERROR", "Connection not found or closed")
            }
        } catch (e: Exception) {
            promise.reject("SEND_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun broadcast(message: String, promise: Promise) {
        try {
            if (server != null) {
                server?.broadcast(message)
                promise.resolve(true)
            } else {
                promise.reject("BROADCAST_ERROR", "Server not running")
            }
        } catch (e: Exception) {
            promise.reject("BROADCAST_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getLocalIPAddress(promise: Promise) {
        try {
            val interfaces = java.net.NetworkInterface.getNetworkInterfaces()
            while (interfaces.hasMoreElements()) {
                val iface = interfaces.nextElement()
                if (iface.isLoopback || !iface.isUp) continue
                val addresses = iface.inetAddresses
                while (addresses.hasMoreElements()) {
                    val addr = addresses.nextElement()
                    if (addr is java.net.Inet4Address) {
                        promise.resolve(addr.hostAddress)
                        return
                    }
                }
            }
            promise.resolve("127.0.0.1")
        } catch (e: Exception) {
            promise.reject("IP_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getGatewayIPAddress(promise: Promise) {
        try {
            val wifiManager = reactContext.applicationContext.getSystemService(android.content.Context.WIFI_SERVICE) as android.net.wifi.WifiManager
            val dhcpInfo = wifiManager.dhcpInfo
            val gatewayIp = dhcpInfo.gateway
            if (gatewayIp == 0) {
                // Return fallback if gateway not set (meaning device might be AP host)
                promise.resolve("0.0.0.0")
                return
            }
            val ipAddress = String.format(
                "%d.%d.%d.%d",
                gatewayIp and 0xff,
                gatewayIp shr 8 and 0xff,
                gatewayIp shr 16 and 0xff,
                gatewayIp shr 24 and 0xff
            )
            promise.resolve(ipAddress)
        } catch (e: Exception) {
            promise.reject("GATEWAY_ERROR", e.message, e)
        }
    }
}
