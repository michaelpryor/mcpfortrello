const USER_AGENT = "mcpfortrello/1.0.0 (+https://mcpfortrello.com)";

export class TrelloClient {
  private apiKey: string;
  private token: string;
  private baseUrl = "https://api.trello.com/1";

  constructor(apiKey: string, token: string) {
    this.apiKey = apiKey;
    this.token = token;
  }

  private authParams(): string {
    return `key=${encodeURIComponent(this.apiKey)}&token=${encodeURIComponent(this.token)}`;
  }

  async get<T = unknown>(path: string, params: Record<string, string> = {}): Promise<T> {
    const searchParams = new URLSearchParams(params);
    const separator = searchParams.toString() ? "&" : "";
    const url = `${this.baseUrl}${path}?${this.authParams()}${separator}${searchParams.toString()}`;
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
    });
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
      headers: {
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
      },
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
      headers: {
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
      },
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
    const response = await fetch(url, {
      method: "DELETE",
      headers: { "User-Agent": USER_AGENT },
    });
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
