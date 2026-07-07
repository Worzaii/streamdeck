import { streamDeck, KeyAction } from "@elgato/streamdeck";
import WebSocket from "ws";

type ConnectionState = "connecting" | "online" | "offline";

class WebSocketManager {
  private pendingRequests = new Map<
    string,
    {
      resolve: (value: any) => void;
      reject: (reason?: any) => void;
    }
  >();
  private generateId(): string {
    return crypto.randomUUID();
  }
  private ws?: WebSocket;
  private reconnectTimer?: NodeJS.Timeout;
  private state: ConnectionState = "offline";

  private visibleActions = new Map<string, KeyAction>();

  private readonly url = "ws://localhost:3000";

  get connectionState(): ConnectionState {
    return this.state;
  }

  get connected(): boolean {
    return this.state === "online";
  }

  async registerVisibleAction(action: KeyAction): Promise<void> {
    this.visibleActions.set(action.id, action);
    await this.updateActionTitle(action);
  }

  unregisterVisibleAction(actionId: string): void {
    this.visibleActions.delete(actionId);
  }

  private async setConnectionState(state: ConnectionState): Promise<void> {
    if (this.state === state) {
      return;
    }

    this.state = state;
    await this.updateVisibleActions();
  }

  private async updateVisibleActions(): Promise<void> {
    await Promise.all(
      [...this.visibleActions.values()].map((action) =>
        this.updateActionTitle(action),
      ),
    );
  }

  private async updateActionTitle(action: KeyAction): Promise<void> {
    await action.setTitle(this.getConnectionTitle());
  }

  private getConnectionTitle(): string {
    switch (this.state) {
      case "connecting":
        return "Connecting";
      case "online":
        return "Online";
      case "offline":
        return "Offline";
    }
  }

  connect(): void {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    streamDeck.logger.info(`Connecting to ${this.url}`);

    void this.setConnectionState("connecting");

    this.ws = new WebSocket(this.url);

    this.ws.on("open", () => {
      streamDeck.logger.info("WebSocket connected");
      void this.setConnectionState("online");
    });

    this.ws.on("message", (data) => {
      try {
        const message = JSON.parse(data.toString());

        if (message.requestId) {
          const pending = this.pendingRequests.get(message.requestId);

          if (pending) {
            pending.resolve(message);
            this.pendingRequests.delete(message.requestId);
            return;
          }
        }

        streamDeck.logger.info(`Unhandled message: ${JSON.stringify(message)}`);
      } catch (err) {
        streamDeck.logger.error(`Invalid JSON received`);
      }
    });

    this.ws.on("close", () => {
      streamDeck.logger.warn("WebSocket disconnected");
      void this.setConnectionState("offline");

      this.reconnectTimer = setTimeout(() => {
        this.connect();
      }, 5000);
    });

    this.ws.on("error", (err) => {
      streamDeck.logger.error(`WebSocket error: ${err.message}`);
      void this.setConnectionState("offline");
    });
  }

  send(data: unknown): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }

    this.ws.send(JSON.stringify(data));
    return true;
  }

  async sendRequest(payload: any): Promise<any> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket not connected");
    }

    const id = this.generateId();

    const message = {
      requestId: id,
      ...payload,
    };

    return new Promise((resolve, reject) => {
      this.pendingRequests.set(id, {
        resolve,
        reject,
      });

      this.ws!.send(JSON.stringify(message));

      setTimeout(() => {
        if (this.pendingRequests.has(id)) {
          this.pendingRequests.delete(id);
          reject(new Error("Request timeout"));
        }
      }, 5000);
    });
  }
  async showTemporaryTitle(
    action: KeyAction,
    title: string,
    ms = 5000,
  ): Promise<void> {
    await action.setTitle(title);

    setTimeout(() => {
      if (this.visibleActions.has(action.id)) {
        void this.updateActionTitle(action);
      }
    }, ms);
  }
}

export const websocketManager = new WebSocketManager();
