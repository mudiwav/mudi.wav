/** Vorschau: kleine Nachbildung von next/server für die echten API-Routen */
export class NextResponse extends Response {
  static json(data: unknown, init?: ResponseInit) {
    const headers = new Headers(init?.headers);
    headers.set("content-type", "application/json");
    return new Response(JSON.stringify(data), { ...init, headers });
  }
}

export type NextRequest = Request & { nextUrl: URL };

export async function connection() {}
