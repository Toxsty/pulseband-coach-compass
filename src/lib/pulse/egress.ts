// Counts bytes of any request leaving for another host. The app makes none, so it stays at 0.
let total = 0;
const subs = new Set<(n: number) => void>();
let installed = false;

function size(body: unknown): number {
  if (body == null) return 0;
  if (typeof body === "string") return new TextEncoder().encode(body).length;
  if (body instanceof Blob) return body.size;
  if (body instanceof ArrayBuffer) return body.byteLength;
  if (ArrayBuffer.isView(body)) return body.byteLength;
  if (body instanceof URLSearchParams) return size(body.toString());
  if (body instanceof FormData) {
    let n = 0;
    body.forEach((v, k) => { n += size(k) + (typeof v === "string" ? size(v) : v.size); });
    return n;
  }
  return 0;
}
function external(url: string | URL | undefined): boolean {
  if (!url) return false;
  try { return new URL(String(url), location.href).host !== location.host; } catch { return false; }
}
function add(url: string | URL | undefined, body: unknown) {
  if (!external(url)) return;
  total += size(String(url)) + size(body);
  subs.forEach((f) => f(total));
}

export function installEgressCounter() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const f = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    add(url, init?.body);
    return f(input, init);
  };
  const open = XMLHttpRequest.prototype.open;
  const send = XMLHttpRequest.prototype.send;
  const urls = new WeakMap<XMLHttpRequest, string>();
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    urls.set(this, String(args[1]));
    return (open as (...a: unknown[]) => void).apply(this, args);
  } as typeof XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    add(urls.get(this), body);
    return send.call(this, body);
  };
  if (navigator.sendBeacon) {
    const beacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => { add(url, data); return beacon(url, data); };
  }
  const wsSend = WebSocket.prototype.send;
  WebSocket.prototype.send = function (this: WebSocket, data: Parameters<WebSocket["send"]>[0]) {
    add(this.url, data);
    return wsSend.call(this, data);
  };
}

export function subscribeEgress(fn: (n: number) => void) {
  subs.add(fn);
  fn(total);
  return () => { subs.delete(fn); };
}
