import { RTCPeerConnection, type RTCDataChannel } from "werift";

/** 同一分享最多三个接收端；身份验证由加密请求完成，连接只承载密文。 */
export class SharingPeers {
  private readonly peers = new Set<RTCPeerConnection>();
  private stopped = false;

  constructor(
    private readonly respond: (packet: string) => Promise<string>,
    private readonly stunUrl = "stun:stun.cloudflare.com:3478"
  ) {}

  async answer(sdp: string): Promise<{ type: "answer"; sdp: string }> {
    if (this.stopped || this.peers.size >= 3 || sdp.length > 32_768 || !sdp.includes("m=application")) throw new Error("直连暂不可用。");
    const peer = new RTCPeerConnection({ iceServers: this.stunUrl ? [{ urls: this.stunUrl }] : [], iceUseIpv6: false });
    this.peers.add(peer);
    const timeout = setTimeout(() => this.remove(peer), 30_000);
    timeout.unref();
    peer.connectionStateChange.subscribe((state) => {
      if (state === "connected") clearTimeout(timeout);
      if (state === "failed" || state === "closed") {
        clearTimeout(timeout);
        this.remove(peer);
      }
    });
    let hasChannel = false;
    peer.onDataChannel.subscribe((channel) => {
      if (hasChannel || channel.label !== "iterlay-share") { channel.close(); return; }
      hasChannel = true;
      channel.stateChange.subscribe((state) => { if (state === "closed") this.remove(peer); });
      this.serve(channel);
    });
    try {
      await peer.setRemoteDescription({ type: "offer", sdp });
      await peer.setLocalDescription(await peer.createAnswer());
      if (this.stopped || !peer.localDescription) throw new Error("分享已结束。");
      return { type: "answer", sdp: peer.localDescription.sdp };
    } catch (error) {
      clearTimeout(timeout);
      this.remove(peer);
      throw error;
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    const peers = [...this.peers];
    this.peers.clear();
    await Promise.allSettled(peers.map((peer) => peer.close()));
  }

  private remove(peer: RTCPeerConnection): void {
    if (this.peers.delete(peer)) void peer.close().catch(() => undefined);
  }

  private serve(channel: RTCDataChannel): void {
    let busy = false;
    channel.onMessage.subscribe((value) => {
      if (busy || this.stopped || typeof value !== "string" || value.length > 8192) return;
      let input: { id?: unknown; packet?: unknown };
      try { input = JSON.parse(value); } catch { return; }
      if (typeof input.id !== "string" || !/^[a-zA-Z0-9-]{1,64}$/.test(input.id) || typeof input.packet !== "string") return;
      busy = true;
      const id = input.id;
      void this.respond(input.packet).then(async (packet) => {
        for (let offset = 0; offset < packet.length; offset += 12_000) {
          const deadline = Date.now() + 30_000;
          while (channel.bufferedAmount > 256 * 1024 && channel.readyState === "open" && !this.stopped) {
            if (Date.now() > deadline) throw new Error("直连发送超时。");
            await new Promise((resolve) => setTimeout(resolve, 10));
          }
          if (channel.readyState !== "open" || this.stopped) return;
          channel.send(JSON.stringify({ id, chunk: packet.slice(offset, offset + 12_000) }));
        }
        if (channel.readyState === "open" && !this.stopped) channel.send(JSON.stringify({ id, done: true }));
      }).catch(() => {
        if (channel.readyState === "open") channel.send(JSON.stringify({ id, error: true }));
      }).finally(() => { busy = false; });
    });
  }
}
