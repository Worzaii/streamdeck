import {
  streamDeck,
  action,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
  WillDisappearEvent,
} from "@elgato/streamdeck";
import { websocketManager } from "../websocket/websocket-manager";

type ButtonPressSettings = {
  websocketUrl?: string;
  websocketMessage?: string;
  responseMode?: "message" | "json" | "none";
};

function getResponseTitle(
  response: any,
  responseMode?: string,
): string | undefined {
  if (responseMode === "none") {
    return undefined;
  }

  if (responseMode === "json") {
    return JSON.stringify(response.data ?? response, null, 2);
  }

  return response.message;
}

@action({ UUID: "net.werzaire.wsclient.ping-test" })
export class PingTest extends SingletonAction<ButtonPressSettings> {
  override async onWillAppear(
    ev: WillAppearEvent<ButtonPressSettings>,
  ): Promise<void> {
    streamDeck.logger.info("PingTest action appeared");
    if (ev.action.isKey()) {
      await websocketManager.registerVisibleAction(ev.action);
    }
  }
  override async onWillDisappear(
    ev: WillDisappearEvent<ButtonPressSettings>,
  ): Promise<void> {
    websocketManager.unregisterVisibleAction(ev.action.id);
  }

  override async onKeyDown(
    ev: KeyDownEvent<ButtonPressSettings>,
  ): Promise<void> {
    streamDeck.logger.info("Button pressed");
    try {
      const response = await websocketManager.sendRequest({ action: "ping" });

      if (!response.success) {
        await ev.action.showAlert();
        await this.showResponseFeedback(ev, response);
        return;
      }

      await ev.action.showOk();
      await this.showResponseFeedback(ev, response);
    } catch {
      await ev.action.showAlert();
    }
  }

  private async showResponseFeedback(
    ev: KeyDownEvent<ButtonPressSettings>,
    response: any,
  ): Promise<void> {
    const responseTitle = getResponseTitle(
      response,
      ev.payload.settings.responseMode,
    );

    if (!responseTitle) {
      return;
    }

    await websocketManager.showTemporaryTitle(ev.action, responseTitle);
  }
}
