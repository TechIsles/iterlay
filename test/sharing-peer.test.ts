import { RTCPeerConnection } from "werift";
import { expect, it } from "vitest";
import { SharingPeers } from "../electron/sharing-peer";

it("transfers a multi-chunk packet over a real local WebRTC data channel and closes it", async () => {
  const payload = "encrypted-packet-".repeat(24_000);
  const sender = new SharingPeers(async (packet) => { expect(packet).toBe("encrypted-request"); return payload; }, "");
  const receiver = new RTCPeerConnection({ iceServers: [], iceUseIpv6: false });
  const channel = receiver.createDataChannel("iterlay-share", { ordered: true });
  try {
    await receiver.setLocalDescription(await receiver.createOffer());
    const answer = await sender.answer(receiver.localDescription!.sdp);
    await receiver.setRemoteDescription(answer);
    await expect.poll(() => channel.readyState, { timeout: 12_000 }).toBe("open");
    const chunks: string[] = [];
    const complete = new Promise<string>((resolve, reject) => {
      channel.onMessage.subscribe((data) => {
        const value = JSON.parse(String(data));
        if (value.error) reject(new Error("sender failed"));
        if (value.chunk) chunks.push(value.chunk);
        if (value.done) resolve(chunks.join(""));
      });
    });
    channel.send(JSON.stringify({ id: "request-1", packet: "encrypted-request" }));
    await expect(complete).resolves.toBe(payload);
    expect(chunks.length).toBeGreaterThan(1);
    await sender.stop();
    await expect(sender.answer(receiver.localDescription!.sdp)).rejects.toThrow("直连暂不可用");
  } finally {
    await sender.stop();
    await receiver.close();
  }
}, 25_000);
