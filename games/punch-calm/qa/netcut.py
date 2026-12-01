# Bộ "cắt mạng" ở tầng TCP — mô phỏng router/Wi-Fi chết giữa máy chơi và máy chủ (KHÔNG dùng chế độ offline của trình duyệt).
# Mỗi máy chơi đi qua một proxy riêng. cut(): giữ nguyên socket nhưng KHÔNG chuyển dữ liệu (gói tin bị giữ lại như TCP
# truyền lại), kết nối mới bị treo; restore(): chuyển tiếp lại toàn bộ dữ liệu bị giữ theo đúng thứ tự (như TCP sau khi
# đường truyền phục hồi). Đây là trường hợp khó nhất: máy khách KHÔNG nhận được tín hiệu đóng kết nối.
import asyncio

class NetCut:
    def __init__(self, listen_port, target_port):
        self.lp, self.tp = listen_port, target_port
        self.up = asyncio.Event(); self.up.set()
        self.server = None
        self.conns = 0
    async def start(self):
        self.server = await asyncio.start_server(self._client, "127.0.0.1", self.lp)
    def cut(self): self.up.clear()
    def restore(self): self.up.set()
    async def _pipe(self, r, w):
        try:
            while True:
                data = await r.read(65536)
                if not data: break
                await self.up.wait()          # mất mạng: dữ liệu bị giữ lại, không mất, không báo đóng
                w.write(data); await w.drain()
        except Exception: pass
        finally:
            try: w.close()
            except Exception: pass
    async def _client(self, cr, cw):
        await self.up.wait()                  # mất mạng: kết nối mới bị treo (như SYN không có hồi âm)
        try: sr, sw = await asyncio.open_connection("127.0.0.1", self.tp)
        except Exception:
            cw.close(); return
        self.conns += 1
        await asyncio.gather(self._pipe(cr, sw), self._pipe(sr, cw))
    async def close(self):
        self.server.close()
