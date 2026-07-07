import {
  action,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
  WillDisappearEvent,
} from "@elgato/streamdeck";
import { websocketManager } from "../websocket/websocket-manager";

type ButtonPressSettings = {
  action?: string;
  responseMode?: "message" | "none";
};

@action({ UUID: "net.werzaire.wsclient.command" })
export class Command extends SingletonAction<ButtonPressSettings> {
  override async onWillAppear(
    ev: WillAppearEvent<ButtonPressSettings>,
  ): Promise<void> {
    if (ev.action.isKey()) {
      await websocketManager.registerVisibleAction(ev.action);
    }
  }

  override onWillDisappear(ev: WillDisappearEvent<ButtonPressSettings>): void {
    websocketManager.unregisterVisibleAction(ev.action.id);
  }

  override async onKeyDown(
    ev: KeyDownEvent<ButtonPressSettings>,
  ): Promise<void> {
    try {
      const response = await websocketManager.sendRequest({
        action: ev.payload.settings.action,
      });

      if (!response.success) {
        await ev.action.showAlert();
        await this.showResponseFeedback(ev, response);
        return;
      }

      await ev.action.showOk();
      await this.showResponseFeedback(ev, response);
    } catch (error) {
      await ev.action.showAlert();
    }
  }

  private async showResponseFeedback(
    ev: KeyDownEvent<ButtonPressSettings>,
    response: any,
  ): Promise<void> {
    if (ev.payload.settings.responseMode === "none" || !response.message) {
      return;
    }

    await websocketManager.showTemporaryTitle(ev.action, response.message);
  }
}
