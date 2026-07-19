import { Scene } from "phaser";
import { EventBus } from "../../events/EventBus";
import type { FrontendRoom } from "../types/roomTypes";
import { BoardManager } from "../managers/BoardManager";
import { InputManager } from "../managers/InputManager";
import { RenderManager } from "../managers/RenderManager";
import { UIManager } from "../managers/UIManager";
import { Announcement } from "../managers/Announcemente";
import { canvasRefresh } from "../../network/gameNetwork";

export class GameScene extends Scene {
  private room!: FrontendRoom;
  private myPlayerId: string = "";

  private boardManager!: BoardManager;
  private inputManager!: InputManager;
  private renderManager!: RenderManager;
  private uiManager!: UIManager;
  private announcement!: Announcement;

  constructor() {
    super("Game");
  }

  // =========================
  // INIT
  // =========================

  init() {}

  create() {
    // Initialize managers
    this.boardManager = new BoardManager(this);
    const { pile, boardContainer } = this.boardManager.create();

    this.renderManager = new RenderManager(this, boardContainer);

    this.inputManager = new InputManager(this, pile);
    this.uiManager = new UIManager(this);
    this.announcement = new Announcement(this);

    this.inputManager.setup();

    this.cameras.main.centerOn(500, 400); // centers the camera on the game board (which is centered at 500, 400)

    // Setup event listeners
    EventBus.on("room_state", this.onRoomState, this);
    EventBus.on("show_colors", this.selectColor, this);
    EventBus.on("display_pass_button", this.passTurn, this);
    EventBus.on("uno", this.uno_announcemente, this);
    EventBus.on("error_front", this.onError, this);
    EventBus.on("not_turn", this.showNotTurn, this);

    this.events.once("shutdown", () => {
      EventBus.off("room_state", this.onRoomState, this);
      EventBus.off("show_colors", this.selectColor, this);
      EventBus.off("display_pass_button", this.passTurn, this);
      EventBus.off("uno", this.uno_announcemente, this);
      EventBus.off("not_turn", this.showNotTurn, this);
      EventBus.off("error_front", this.onError, this);
      this.uiManager.hideAll();
    });

    canvasRefresh();
  }

  private onRoomState(room: FrontendRoom) {
    // Guard: prevent render before scene is fully initialized
    // if (!this.scene.isActive()) return;
    this.uiManager.hidePassTurnButtons(); 

    this.room = room;

    if (room.state !== "playing")
      return;

    if (!this.myPlayerId) {
      const observer = room.players.find((p) => p.isTheObserver);
      if (observer) {
        this.myPlayerId = observer.id;
        this.renderManager.setMyPlayerId(observer.id);
      }
    }

    const isMyTurn = this.myPlayerId === room.current_turn;
    this.inputManager.setCanPlay(isMyTurn);
    this.renderManager.setCanDraw(isMyTurn);
    if (this.myPlayerId !== room.current_turn) {
      this.uiManager.hidePassTurnButtons();
      this.uiManager.hideWildColorButtons(); // hide wild color buttons for players whose turn it isn't, otherwise they'd see them and get confused
    }
    this.renderManager.render(room);
  }

  private selectColor() {
    this.uiManager.showWildColorButtons();
  }

  private passTurn() {
    if (this.myPlayerId !== this.room?.current_turn) return;
    this.uiManager.showPassTurnButtons();
  }

  private showNotTurn() {
    if (!this.sys?.game) return; // guards against a race where the scene is destroyed but a socket event still triggers this render
    const txt = this.add.text(500, 400, "It's not your turn yet", {
      fontSize: "36px",
      color: "#ff4444",
      fontStyle: "bold",
      stroke: "#000",
      strokeThickness: 4,
    });
    txt.setOrigin(0.5);
    txt.setDepth(9000);
    this.tweens.add({
      targets: txt,
      alpha: 0,
      y: 350,
      duration: 2000,
      onComplete: () => txt.destroy(),
    });
  }

  private uno_announcemente() {
    this.announcement.uno();
  }

  private onError(text: string) {
    this.announcement.announceError(text);
  }
}
