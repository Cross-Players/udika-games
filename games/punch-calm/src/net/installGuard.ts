// Import ĐẦU TIÊN ở mỗi trang: chặn telemetry MediaPipe (mọi bản) + mọi yêu cầu ra Internet (bản sự kiện offline).
import { installNetGuard } from "./netGuard";
installNetGuard((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_EVENT_BUILD === "1");
