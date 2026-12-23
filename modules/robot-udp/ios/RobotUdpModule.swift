import ExpoModulesCore
import Darwin
import Foundation

public final class RobotUdpModule: Module {
  private let queue = DispatchQueue(label: "robot.udp")
  private var timer: DispatchSourceTimer?
  private var fd: Int32 = -1

  public func definition() -> ModuleDefinition {
    Name("RobotUdp")
    Events("packet", "failure")
    Function("start") { (token: Int) in
      self.queue.async { self.openStream(token) }
    }
    Function("stop") { self.queue.async { self.closeStream() } }
    OnDestroy { self.queue.async { self.closeStream() } }
  }

  private func closeStream() {
    timer?.cancel()
    timer = nil
    if fd >= 0 { Darwin.close(fd) }
    fd = -1
  }

  private func fail(_ token: Int) {
    closeStream()
    sendEvent("failure", ["token": token])
  }

  private func openStream(_ token: Int) {
    closeStream()
    fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
    guard fd >= 0 else { return fail(token) }
    let size = socklen_t(MemoryLayout<sockaddr_in>.size)
    var addr = sockaddr_in()
    addr.sin_len = UInt8(size)
    addr.sin_family = sa_family_t(AF_INET)
    addr.sin_port = UInt16(4210).bigEndian
    let result = withUnsafePointer(to: &addr) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { Darwin.bind(fd, $0, size) }
    }
    guard result == 0 else { return fail(token) }
    let host = inet_addr("192.168.4.1")
    addr.sin_addr.s_addr = host
    addr.sin_port = UInt16(4211).bigEndian
    let hello = Array("MERHABA".utf8)
    var next = DispatchTime.now()
    let task = DispatchSource.makeTimerSource(queue: queue)
    task.schedule(deadline: .now(), repeating: .milliseconds(25))
    task.setEventHandler { [weak self] in
      guard let self, self.fd >= 0 else { return }
      if DispatchTime.now() >= next {
        let sent = withUnsafePointer(to: &addr) { ptr in
          ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            sendto(self.fd, hello, hello.count, 0, $0, size)
          }
        }
        guard sent == hello.count else { return self.fail(token) }
        next = .now() + .seconds(1)
      }
      var bytes = [UInt8](repeating: 0, count: 1093)
      for _ in 0..<16 {
        var source = sockaddr_in()
        var len = size
        let n = withUnsafeMutablePointer(to: &source) {
          $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            recvfrom(self.fd, &bytes, 1093, MSG_DONTWAIT, $0, &len)
          }
        }
        if n < 0 {
          if errno != EAGAIN && errno != EINTR { self.fail(token) }
          break
        }
        if source.sin_addr.s_addr == host && (120...1092).contains(n) {
          self.sendEvent("packet", ["token": token, "bytes": Array(bytes.prefix(n))])
        }
      }
    }
    timer = task
    task.resume()
  }
}
