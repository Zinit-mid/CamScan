package vn.scanviet.image

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.net.ConnectException
import java.net.InetSocketAddress
import java.net.NoRouteToHostException
import java.net.Socket
import java.net.SocketTimeoutException
import java.net.URLEncoder
import java.net.UnknownHostException
import java.security.MessageDigest

internal object LanConnect {
  private const val CONNECT_TIMEOUT_MS = 8_000
  private const val READ_TIMEOUT_MS = 30_000
  private const val MAX_JSON_BODY = 2 * 1024 * 1024
  private const val MAX_FILE_BYTES = 250L * 1024L * 1024L

  private fun openSocket(host: String, port: Int): Socket {
    val cleanHost = host.trim()
    val socket = Socket()
    try {
      socket.soTimeout = READ_TIMEOUT_MS
      socket.connect(InetSocketAddress(cleanHost, port), CONNECT_TIMEOUT_MS)
      return socket
    } catch (e: SocketTimeoutException) {
      runCatching { socket.close() }
      error(
        "Không kết nối được tới PC $cleanHost:$port (hết thời gian chờ 8 giây). " +
          "Hãy kiểm tra trên Tool PC đã bật 'Kết nối điện thoại', đúng IP LAN và đã bấm 'Mở tường lửa' chưa."
      )
    } catch (e: ConnectException) {
      runCatching { socket.close() }
      error("PC $cleanHost:$port chưa mở kết nối. Hãy mở Tool PC và bấm 'Bật kết nối điện thoại'.")
    } catch (e: NoRouteToHostException) {
      runCatching { socket.close() }
      error("Không tìm thấy máy tính $cleanHost trong mạng Wi-Fi hiện tại. Kiểm tra 2 máy có chung Wi-Fi/Hotspot không.")
    } catch (e: UnknownHostException) {
      runCatching { socket.close() }
      error("Địa chỉ PC $cleanHost không hợp lệ trong mạng nội bộ.")
    } catch (e: Exception) {
      runCatching { socket.close() }
      throw e
    }
  }

  private fun requirePrivateLan(host: String, port: Int) {
    require(port in 1024..65535) { "Cổng kết nối không hợp lệ." }
    val parts = host.trim().split('.')
    require(parts.size == 4) { "Chỉ chấp nhận địa chỉ IPv4 mạng LAN." }
    val nums = parts.map { it.toIntOrNull() ?: -1 }
    require(nums.all { it in 0..255 }) { "Địa chỉ IP không hợp lệ." }
    val a = nums[0]
    val b = nums[1]
    val ok = (a == 10) || (a == 172 && b in 16..31) || (a == 192 && b == 168) || (a == 127)
    require(ok) { "Chỉ cho phép kết nối tới địa chỉ IP mạng nội bộ (LAN/Wi-Fi)." }
  }

  private fun requireSafePath(path: String) {
    require(path.startsWith("/api/v1/") && !path.contains('\r') && !path.contains('\n') && !path.contains("..")) {
      "Đường dẫn API không hợp lệ."
    }
  }

  private fun sha256Hex(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    val buf = ByteArray(65536)
    file.inputStream().use { input ->
      while (true) {
        val n = input.read(buf)
        if (n <= 0) break
        digest.update(buf, 0, n)
      }
    }
    return digest.digest().joinToString("") { "%02X".format(it.toInt() and 255) }
  }

  private fun readHeaderBlock(input: BufferedInputStream): Pair<Int, Map<String, String>> {
    val headerBuf = ByteArrayOutputStream()
    var matched = 0
    while (true) {
      val b = input.read()
      if (b < 0) error("Máy tính đóng kết nối đột ngột.")
      headerBuf.write(b)
      if (headerBuf.size() > 32 * 1024) error("Phản hồi HTTP quá lớn.")
      matched = when {
        matched == 0 && b == '\r'.code -> 1
        matched == 1 && b == '\n'.code -> 2
        matched == 2 && b == '\r'.code -> 3
        matched == 3 && b == '\n'.code -> 4
        b == '\r'.code -> 1
        else -> 0
      }
      if (matched == 4) break
    }
    val lines = headerBuf.toString(Charsets.UTF_8.name()).split("\r\n")
    val statusLine = lines.firstOrNull() ?: error("Thiếu dòng trạng thái HTTP.")
    val status = statusLine.split(' ').getOrNull(1)?.toIntOrNull()
      ?: error("Mã trạng thái HTTP không hợp lệ.")
    val headers = LinkedHashMap<String, String>()
    for (line in lines.drop(1)) {
      val idx = line.indexOf(':')
      if (idx > 0) {
        headers[line.substring(0, idx).trim().lowercase()] = line.substring(idx + 1).trim()
      }
    }
    return status to headers
  }

  private fun readBodyBytes(input: InputStream, contentLength: Long?): ByteArray {
    val out = ByteArrayOutputStream()
    val buf = ByteArray(16384)
    var total = 0L
    if (contentLength != null) {
      require(contentLength in 0..MAX_JSON_BODY) { "Nội dung phản hồi vượt giới hạn." }
      while (total < contentLength) {
        val want = minOf(buf.size.toLong(), contentLength - total).toInt()
        val n = input.read(buf, 0, want)
        if (n <= 0) break
        out.write(buf, 0, n)
        total += n
      }
    } else {
      while (true) {
        val n = input.read(buf)
        if (n <= 0) break
        total += n
        require(total <= MAX_JSON_BODY) { "Nội dung phản hồi vượt giới hạn." }
        out.write(buf, 0, n)
      }
    }
    return out.toByteArray()
  }

  fun request(
    host: String,
    port: Int,
    method: String,
    path: String,
    token: String,
    jsonBody: String
  ): Map<String, Any> {
    requirePrivateLan(host, port)
    requireSafePath(path)
    require(method in setOf("GET", "POST")) { "Phương thức không được hỗ trợ." }
    val cleanToken = token.trim()
    require(!cleanToken.contains('\r') && !cleanToken.contains('\n')) { "Token không hợp lệ." }
    val bodyBytes = if (jsonBody.isEmpty()) ByteArray(0) else jsonBody.toByteArray(Charsets.UTF_8)

    openSocket(host, port).use { socket ->
      val out = socket.getOutputStream()
      val sb = StringBuilder()
      sb.append("$method $path HTTP/1.1\r\n")
      sb.append("Host: ${host.trim()}:$port\r\n")
      sb.append("Connection: close\r\n")
      if (cleanToken.isNotEmpty()) sb.append("Authorization: Bearer $cleanToken\r\n")
      if (bodyBytes.isNotEmpty()) {
        sb.append("Content-Type: application/json; charset=utf-8\r\n")
        sb.append("Content-Length: ${bodyBytes.size}\r\n")
      } else if (method == "POST") {
        sb.append("Content-Length: 0\r\n")
      }
      sb.append("\r\n")
      out.write(sb.toString().toByteArray(Charsets.UTF_8))
      if (bodyBytes.isNotEmpty()) out.write(bodyBytes)
      out.flush()

      val input = BufferedInputStream(socket.getInputStream())
      val (status, headers) = readHeaderBlock(input)
      val len = headers["content-length"]?.toLongOrNull()
      val text = readBodyBytes(input, len).toString(Charsets.UTF_8)
      return mapOf("status" to status, "body" to text)
    }
  }

  fun upload(
    host: String,
    port: Int,
    token: String,
    sourceFile: File,
    fileName: String,
    mime: String
  ): Map<String, Any> {
    requirePrivateLan(host, port)
    val cleanToken = token.trim()
    require(cleanToken.isNotEmpty() && !cleanToken.contains('\r') && !cleanToken.contains('\n')) {
      "Thiếu phiên ghép nối hợp lệ."
    }
    require(sourceFile.isFile && sourceFile.length() > 0) { "Không tìm thấy tệp cần gửi." }
    require(sourceFile.length() <= MAX_FILE_BYTES) { "Tệp vượt quá giới hạn 250 MB." }

    val sha = sha256Hex(sourceFile)
    val encodedName = URLEncoder.encode(fileName, "UTF-8").replace("+", "%20")
    val safeMime = mime.replace(Regex("[\r\n]"), "").ifEmpty { "application/octet-stream" }

    openSocket(host, port).use { socket ->
      val out = socket.getOutputStream()
      val headers = buildString {
        append("POST /api/v1/upload HTTP/1.1\r\n")
        append("Host: ${host.trim()}:$port\r\n")
        append("Connection: close\r\n")
        append("Authorization: Bearer $cleanToken\r\n")
        append("Content-Type: $safeMime\r\n")
        append("Content-Length: ${sourceFile.length()}\r\n")
        append("X-File-Name: $encodedName\r\n")
        append("X-File-Sha256: $sha\r\n")
        append("X-File-Mime: $safeMime\r\n")
        append("\r\n")
      }
      out.write(headers.toByteArray(Charsets.UTF_8))
      val buf = ByteArray(65536)
      sourceFile.inputStream().use { input ->
        while (true) {
          val n = input.read(buf)
          if (n <= 0) break
          out.write(buf, 0, n)
        }
      }
      out.flush()

      val input = BufferedInputStream(socket.getInputStream())
      val (status, respHeaders) = readHeaderBlock(input)
      val len = respHeaders["content-length"]?.toLongOrNull()
      val text = readBodyBytes(input, len).toString(Charsets.UTF_8)
      return mapOf("status" to status, "body" to text, "sha256" to sha, "size" to sourceFile.length())
    }
  }

  fun download(
    host: String,
    port: Int,
    token: String,
    path: String,
    destFile: File,
    expectedSha256: String
  ): Map<String, Any> {
    requirePrivateLan(host, port)
    requireSafePath(path)
    val cleanToken = token.trim()
    require(cleanToken.isNotEmpty() && !cleanToken.contains('\r') && !cleanToken.contains('\n')) {
      "Thiếu phiên ghép nối hợp lệ."
    }

    destFile.parentFile?.mkdirs()
    val tmp = File(destFile.parentFile, destFile.name + ".tmp")
    if (tmp.exists()) tmp.delete()

    try {
      openSocket(host, port).use { socket ->
        val out = socket.getOutputStream()
        val req = buildString {
          append("GET $path HTTP/1.1\r\n")
          append("Host: ${host.trim()}:$port\r\n")
          append("Connection: close\r\n")
          append("Authorization: Bearer $cleanToken\r\n")
          append("\r\n")
        }
        out.write(req.toByteArray(Charsets.UTF_8))
        out.flush()

        val input = BufferedInputStream(socket.getInputStream())
        val (status, headers) = readHeaderBlock(input)
        val contentLength = headers["content-length"]?.toLongOrNull()
        if (status != 200) {
          val errText = readBodyBytes(input, contentLength).toString(Charsets.UTF_8)
          error("PC trả lỗi HTTP $status: $errText")
        }
        require(contentLength != null && contentLength > 0 && contentLength <= MAX_FILE_BYTES) {
          "Kích thước tệp từ PC không hợp lệ."
        }

        val digest = MessageDigest.getInstance("SHA-256")
        var total = 0L
        val buf = ByteArray(65536)
        FileOutputStream(tmp).use { fos ->
          while (total < contentLength) {
            val want = minOf(buf.size.toLong(), contentLength - total).toInt()
            val n = input.read(buf, 0, want)
            if (n <= 0) break
            fos.write(buf, 0, n)
            digest.update(buf, 0, n)
            total += n
          }
          fos.fd.sync()
        }
        require(total == contentLength) { "Tệp tải bị đứt giữa chừng ($total / $contentLength byte)." }
        val actualSha = digest.digest().joinToString("") { "%02X".format(it.toInt() and 255) }
        val wantSha = expectedSha256.trim().ifEmpty { headers["x-file-sha256"]?.trim().orEmpty() }
        if (wantSha.isNotEmpty()) {
          require(actualSha.equals(wantSha, ignoreCase = true)) {
            "Mã kiểm tra SHA-256 không khớp. Tệp có thể bị lỗi khi truyền."
          }
        }
        if (destFile.exists()) destFile.delete()
        require(tmp.renameTo(destFile)) { "Không thể lưu tệp đã tải." }
        return mapOf("status" to status, "size" to total, "sha256" to actualSha)
      }
    } catch (e: Exception) {
      if (tmp.exists()) tmp.delete()
      throw e
    }
  }
}
