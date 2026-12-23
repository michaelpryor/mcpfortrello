export class TrelloClient {
  private apiKey: string;
  private token: string;
  private baseUrl: string;

  constructor(apiKey: string, token: string, baseUrl = "https://api.trello.com/1") {
    this.apiKey = apiKey;
    this.token = token;
    this.baseUrl = baseUrl;
  }

  private authParams(): string {
    return `key=${encodeURIComponent(this.apiKey)}&token=${encodeURIComponent(this.token)}`;
  }

  async get<T = unknown>(path: string, params: Record<string, string> = {}): Promise<T> {
    const searchParams = new URLSearchParams(params);
    const separator = searchParams.toString() ? "&" : "";
    const url = `${this.baseUrl}${path}?${this.authParams()}${separator}${searchParams.toString()}`;
    const response = await fetch(url);
    if (!response.ok) {
      const body = await response.text();
      throw new TrelloApiError(response.status, body, path);
    }
    return response.json() as Promise<T>;
  }

  async post<T = unknown>(path: string, body: Record<string, unknown> = {}): Promise<T> {
    const url = `${this.baseUrl}${path}?${this.authParams()}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new TrelloApiError(response.status, text, path);
    }
    return response.json() as Promise<T>;
  }

  async put<T = unknown>(path: string, body: Record<string, unknown> = {}): Promise<T> {
    const url = `${this.baseUrl}${path}?${this.authParams()}`;
    const response = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new TrelloApiError(response.status, text, path);
    }
    return response.json() as Promise<T>;
  }

  async delete(path: string): Promise<void> {
    const url = `${this.baseUrl}${path}?${this.authParams()}`;
    const response = await fetch(url, { method: "DELETE" });
    if (!response.ok) {
      const text = await response.text();
      throw new TrelloApiError(response.status, text, path);
    }
  }
}

export class TrelloApiError extends Error {
  constructor(
    public status: number,
    public body: string,
    public path: string,
  ) {
    super(`Trello API error ${status} on ${path}: ${body}`);
    this.name = "TrelloApiError";
  }
}
