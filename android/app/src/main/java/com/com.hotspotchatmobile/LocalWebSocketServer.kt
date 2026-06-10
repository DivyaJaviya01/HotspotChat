package com.hotspotchatmobile

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.java_websocket.WebSocket
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.server.WebSocketServer
import java.net.InetSocketAddress
import java.util.concurrent.ConcurrentHashMap

class LocalWebSocketServer(port: Int, private val reactContext: ReactContext) : WebSocketServer(InetSocketAddress(port)) {

    val connectionsMap = ConcurrentHashMap<String, WebSocket>()

    private fun sendEvent(eventName: String, params: WritableMap) {
        if (reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(eventName, params)
        }
    }

    override fun onOpen(conn: WebSocket?, handshake: ClientHandshake?) {
        if (conn == null) return
        val id = conn.hashCode().toString()
        connectionsMap[id] = conn

        val params = Arguments.createMap().apply {
            putString("connectionId", id)
            putString("ipAddress", conn.remoteSocketAddress?.address?.hostAddress ?: "")
        }
        sendEvent("onConnectionOpen", params)
    }

    override fun onClose(conn: WebSocket?, code: Int, reason: String?, remote: Boolean) {
        if (conn == null) return
        val id = conn.hashCode().toString()
        connectionsMap.remove(id)

        val params = Arguments.createMap().apply {
            putString("connectionId", id)
            putInt("code", code)
            putString("reason", reason ?: "")
            putBoolean("remote", remote)
        }
        sendEvent("onConnectionClose", params)
    }

    override fun onMessage(conn: WebSocket?, message: String?) {
        if (conn == null || message == null) return
        val id = conn.hashCode().toString()

        val params = Arguments.createMap().apply {
            putString("connectionId", id)
            putString("message", message)
        }
        sendEvent("onMessageReceived", params)
    }

    override fun onError(conn: WebSocket?, ex: Exception?) {
        val params = Arguments.createMap().apply {
            putString("connectionId", conn?.hashCode()?.toString() ?: "server")
            putString("error", ex?.message ?: "Unknown error")
        }
        sendEvent("onError", params)
    }

    override fun onStart() {
        val params = Arguments.createMap().apply {
            putString("status", "started")
        }
        sendEvent("onServerStarted", params)
    }
}
