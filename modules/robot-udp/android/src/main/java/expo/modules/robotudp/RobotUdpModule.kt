package expo.modules.robotudp

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.*
import android.os.SystemClock
import kotlin.concurrent.thread

class RobotUdpModule : Module() {
  @Volatile private var active: DatagramSocket? = null

  override fun definition() = ModuleDefinition {
    Name("RobotUdp")
    Events("packet", "failure")
    Function("targetSdk") { appContext.reactContext?.applicationInfo?.targetSdkVersion ?: 0 }
    Function("start") { token: Int -> openStream(token) }
    Function("stop") { closeStream() }
    OnDestroy { closeStream() }
  }

  private fun closeStream() {
    val old = active
    active = null
    old?.close()
  }

  private fun openStream(token: Int) {
    closeStream()
    val socket = DatagramSocket(null as SocketAddress?)
    active = socket
    thread(name = "RobotUdp") {
      try {
        socket.use {
          val host = InetAddress.getByName("192.168.4.1")
          socket.bind(InetSocketAddress(InetAddress.getByName("0.0.0.0"), 4210))
          socket.soTimeout = 200
          val hello = "MERHABA".toByteArray(Charsets.US_ASCII)
          val bytes = ByteArray(1093)
          var next = 0L
          while (active === socket) {
            val now = SystemClock.elapsedRealtime()
            if (now >= next) {
              socket.send(DatagramPacket(hello, hello.size, host, 4211))
              next = now + 1000
            }
            val p = DatagramPacket(bytes, bytes.size)
            try { socket.receive(p) } catch (_: SocketTimeoutException) { continue }
            if (p.address == host && p.length in 120..1092) {
              sendEvent("packet", mapOf("token" to token, "bytes" to List(p.length) { i -> bytes[i].toInt() and 255 }))
            }
          }
        }
      } catch (_: Exception) {
        if (active === socket) sendEvent("failure", mapOf("token" to token))
      }
    }
  }
}
