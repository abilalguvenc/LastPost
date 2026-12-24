/** Which kind of build this is. The ingest key decides on the server; a different value here only gives a warning there. */
export type Environment = "development" | "playtest" | "production";
/**
 * When the SDK may talk to the server for the first time.
 *
 * - `"load"`: right after `init`, to read the project's settings. No identifier is sent.
 * - `"open"`: when the feedback form opens (or `qa.capture()` is called).
 * - `"send"`: only when the player sends something.
 *
 * With `"open"` and `"send"` play data and errors stay off until the game calls `qa.setConsent`.
 */
export type ConnectMode = "load" | "open" | "send";
/** A position in the game's own units. */
export type Vec3 = [x: number, y: number, z: number];
/** A value EasyQA can store next to a report, an error or an event. */
export type Value = string | number | boolean | null;
/** A flat list of names and values. Names use letters, digits, `_`, `.` and `-`, 64 characters at most. */
export type Values = Record<string, Value>;
/** What the player calls the version, and what the team needs to find it again. */
export interface BuildInfo {
    /** The version players see, for example `"0.4.3"`. */
    version: string;
    /** `"Shipping"` for the public build, `"Development"` for your own. Default: `"Shipping"`, or `"Development"` when `environment` is. */
    configuration?: string;
    /** Commit or changelist. */
    changelist?: string;
    /** Branch the build came from. */
    branch?: string;
    /** Engine and version as free text, for example `"three r181"`. */
    engine?: string;
}
/** Who is playing. EasyQA stores a keyed hash of the id, never the id itself. */
export interface Player {
    /** Your own stable id for this player, 1 to 128 characters. */
    id: string;
    /** Where the id comes from. Default: `"custom"`. */
    idType?: "steam" | "epic" | "xbox" | "psn" | "nintendo" | "custom";
    /** Name the team sees next to the report, 64 characters at most. */
    displayName?: string;
    /** Age group from the platform or your own age check. The SDK never asks for it. */
    ageGroup?: "adult" | "teen" | "child" | "unknown";
}
/** Where the player is. `pos` is in the game's own units. */
export interface Position {
    /** Level, zone or map name. */
    map?: string;
    /** Position in the game's own units. */
    pos: Vec3;
    /** Direction the player looks at, in degrees. */
    yaw?: number;
}
/** Settings of the rolling clip. It runs only after the player allowed it. */
export interface ClipOptions {
    /** Length in seconds. The plan of the project sets the upper limit. Default: 30. */
    seconds?: number;
    /** Pictures a second. Default: 15. */
    fps?: number;
    /** Width in pixels; the height follows. Default: 960. */
    width?: number;
}
/** The canvas or canvases of the game, back to front when there are several. */
export type CanvasSource = HTMLCanvasElement | HTMLCanvasElement[] | null | undefined;
/** Options of `EasyQA.init`. Only `key`, `game` and `build` are needed. */
export interface InitOptions {
    /** Public ingest key of the project (`eqa_ik_...`). It can only send, never read, so it may ship in the page. */
    key: string;
    /** Short name of the game, for example `"LastPost"`. */
    game: string;
    /** Version of the game. A plain string is the version. */
    build: BuildInfo | string;
    /** Default: `"production"`. */
    environment?: Environment;
    /** Address of the ingest service. Default: `https://ingest.easyqa.io`. */
    endpoint?: string;
    /** When the first request may happen. Default: `"load"`. */
    connect?: ConnectMode;
    /** What the screenshot and the clip show. Default: the largest canvas of the page. */
    canvas?: () => CanvasSource;
    /** Replaces the screenshot step, for games that render elsewhere. Resolve with a JPEG or PNG. */
    screenshot?: () => Promise<Blob | null>;
    /**
     * Key that opens the form, as `KeyboardEvent.code`, or null for none. Default: `"Digit8"`, the key 8.
     *
     * The key is taken from the game: your own handlers do not see it. While a text field of the page has the focus it is
     * left alone, but the SDK cannot see a text field that the game draws inside its canvas, as Unity and Godot do. Then a
     * name with an 8 in it opens the form. In such a game use `null` and call `qa.open()` from your own binding, or switch
     * the key off with `qa.setHotkey(false)` while your text field is active. The same goes for a hotbar on the number keys.
     */
    hotkey?: string | null;
    /** Shows a small "Feedback" button, for touch screens. Default: false. */
    button?: boolean;
    /** The last seconds as a clip, or false. Default: 30 seconds, 15 pictures a second, 960 pixels wide. */
    clip?: ClipOptions | false;
    /** Keeps the last console lines in memory, for reports. Default: true. */
    console?: boolean;
    /** Sends uncaught errors when the player allowed crash reports. Default: true. */
    errors?: boolean;
    /** Measures frame times when the player allowed play data. Default: true. */
    performance?: boolean;
    /** Where the player is right now, or null. Read every few seconds and when a report or an error is made. */
    positions?: (() => Position | null) | null;
    /** State of the game that goes with a report or an error, for example the seed or the wave. */
    context?: (() => Values) | null;
    /** Who is playing. Default: this browser counts as the player. */
    player?: Player | null;
    /**
     * `"panel"`: the SDK asks the player when the project requires it. `"game"`: the game asks and calls
     * `qa.setConsent`; the `consent` event says when an answer is needed. Default: `"panel"`.
     */
    consent?: "panel" | "game";
    /** Colours and shape of the default form. */
    theme?: Theme;
    /** Language of the form, for example `"de"`. Default: the language of the browser. */
    locale?: string;
    /** Replaces words of the default form by their name, see `Strings`. */
    strings?: Strings;
    /** Nonce of the page's content security policy, needed only by browsers without constructable stylesheets. */
    nonce?: string;
    /** Called when a screen of the SDK covers the game: pause it. For the form that is once the picture is taken, a moment after it came up. */
    onOpen?: () => void;
    /** Called after the form closed. */
    onClose?: () => void;
}
/**
 * The words of the default form, by name, with the English text of each. `{name}` is filled in. The first five are the
 * project's own, from its settings; a text given here wins.
 */
export interface Strings {
    /** Title of the form. */
    title?: string;
    /** Label of the text field. */
    descriptionLabel?: string;
    /** Hint inside the empty text field. */
    descriptionPlaceholder?: string;
    /** Line under the attachments that says what is added automatically. */
    contextNote?: string;
    /** Label of the send button. */
    submitLabel?: string;
    /** Close */
    close?: string;
    /** Esc */
    esc?: string;
    /** Cancel */
    cancel?: string;
    /** Back */
    back?: string;
    /** Yes */
    yes?: string;
    /** No */
    no?: string;
    /** View */
    view?: string;
    /** Hide */
    hide?: string;
    /** Try again */
    retry?: string;
    /** What is it about? */
    tags?: string;
    /** How bad is it? */
    severity?: string;
    /** How can the team reach you? */
    contact?: string;
    /** Optional. A Discord name, for example. */
    contactHint?: string;
    /** What's attached */
    attached?: string;
    /** Screenshot */
    screenshot?: string;
    /** Clip: the last {seconds} seconds */
    clip?: string;
    /** Clip: {from} to {to} ({seconds} s) */
    clipPart?: string;
    /** Switched off: the clip still shows what you blacked out. */
    clipOff?: string;
    /** The clip still shows what you blacked out. */
    clipShows?: string;
    /** Switched off: your changes could not be saved. */
    notSaved?: string;
    /** Game log */
    log?: string;
    /** Watch and trim */
    watch?: string;
    /** Details */
    details?: string;
    /** Taking the picture */
    taking?: string;
    /** Draw */
    draw?: string;
    /** Black out */
    blackout?: string;
    /** Undo */
    undo?: string;
    /** Retake */
    retake?: string;
    /** Draw on the picture, or black out what nobody should see. */
    drawHint?: string;
    /** Play */
    play?: string;
    /** Pause */
    pause?: string;
    /** Start of the clip */
    trimStart?: string;
    /** End of the clip */
    trimEnd?: string;
    /** Sends the whole clip. Drag either end to send less. */
    trimWhole?: string;
    /** Sends {from} to {to}. */
    trimPart?: string;
    /** Answer "{label}" to send. */
    need?: string;
    /** You're offline. The report is saved and sent when you're back online. */
    offline?: string;
    /** This game does not take feedback right now. */
    off?: string;
    /** Sending the report */
    sending?: string;
    /** Sent. Thanks, the team has it. */
    sent?: string;
    /** Your saved report was sent. */
    sentLater?: string;
    /** Report {id} */
    report?: string;
    /** Couldn't send right now. It's saved and will send when you're back online. */
    queued?: string;
    /** Couldn't send right now. It will send when you're back online, if this page stays open. */
    queuedOpen?: string;
    /** Game version */
    version?: string;
    /** Browser */
    browser?: string;
    /** System */
    system?: string;
    /** Graphics */
    graphics?: string;
    /** Screen */
    screen?: string;
    /** Frames a second */
    fps?: string;
    /** Map */
    map?: string;
    /** Position */
    position?: string;
    /** Player */
    player?: string;
    /** This browser, without a name */
    thisBrowser?: string;
    /** Sign in */
    signIn?: string;
    /** Signed in as {name} */
    signedIn?: string;
    /** Sign out */
    signOut?: string;
    /** Sign in as a tester */
    signInTitle?: string;
    /** Scan the code with your phone, or open {address} and enter the code. */
    signInText?: string;
    /** Open the page */
    signInOpen?: string;
    /** Waiting for you to approve the sign-in. */
    signInWait?: string;
    /** That code is no longer valid. */
    signInGone?: string;
    /** Couldn't start the sign-in. Check your connection and try again. */
    signInFail?: string;
    /** My reports */
    myReports?: string;
    /** No reports yet. */
    noReports?: string;
    /** Received */
    received?: string;
    /** In progress */
    in_progress?: string;
    /** Fixed */
    fixed?: string;
    /** Closed */
    closed?: string;
    /** Fixed in {build} */
    fixedIn?: string;
    /** Help improve {game} */
    consentTitle?: string;
    /** You choose what this game may send to its makers. You can change it later. */
    consentBody?: string;
    /** Privacy policy */
    privacy?: string;
    /** Choose */
    choose?: string;
    /** Reject all */
    rejectAll?: string;
    /** Accept all */
    acceptAll?: string;
    /** Save choices */
    save?: string;
    /** Error reports */
    crash?: string;
    /** When the game breaks, a report is sent by itself. */
    crashHint?: string;
    /** Play data */
    telemetry?: string;
    /** Sessions, frame rates and where things happen in the game. */
    telemetryHint?: string;
    /** Clips */
    media?: string;
    /** The last seconds stay in memory, so your report can show what happened. */
    mediaHint?: string;
    /** Surveys */
    surveys?: string;
    /** A few short questions about the game, now and then. */
    surveysHint?: string;
    /** A question about the game */
    survey?: string;
    /** Answer */
    answer?: string;
    /** Not now */
    notNow?: string;
    /** Send */
    send?: string;
    /** required */
    required?: string;
    /** Answer the required questions to send. */
    needAnswers?: string;
    /** Thanks for your answers. */
    thanks?: string;
    /** Feedback */
    feedback?: string;
}
/** Look of the default form. Every value is a CSS value. */
export interface Theme {
    accent?: string;
    background?: string;
    text?: string;
    radius?: string;
    font?: string;
}
/** The picture that goes with a report. */
export interface Screenshot {
    /** The file as it is sent, JPEG or PNG. */
    readonly blob: Blob;
    /** Object URL for an `<img>`. Valid until `capture.dispose()`. */
    readonly url: string;
    readonly width: number;
    readonly height: number;
}
/** The last seconds before the capture. */
export interface Clip {
    /** Object URL for a `<video>`. Changes after `trim`. Null when this browser recorded single pictures that a `<video>` cannot play. */
    readonly url: string | null;
    /** Length in milliseconds. */
    readonly durationMs: number;
    /** The moment of the capture, in milliseconds from the start. */
    readonly markerMs: number;
    /** Size in bytes. */
    readonly size: number;
    /** Keeps only this part. The start moves back to the nearest key frame. Can be called again; the times always count from the first recorded frame. */
    trim(fromMs: number, toMs: number): Promise<void>;
    /** Throws the clip away. */
    remove(): void;
}
/** The console lines that go with a report. Tokens and addresses are already taken out. */
export interface CapturedLog {
    readonly lines: readonly string[];
    /** All lines as one text. */
    readonly text: string;
}
/** Everything the SDK collected at the moment of `qa.capture()`. Nothing of it has left the page yet. */
export interface Capture {
    /** The moment of the capture. */
    readonly capturedAt: Date;
    /** Null when no picture could be taken or the player removed it. */
    readonly screenshot: Screenshot | null;
    /** Null without permission for clips, or when nothing was recorded. */
    readonly clip: Clip | null;
    readonly log: CapturedLog;
    /** What is added automatically: version, browser, graphics card, frame rate, map, position and your own context. */
    readonly context: Readonly<Context>;
    /** Takes the picture again. The clip, the log and the context stay as they are. */
    retake(): Promise<Screenshot | null>;
    /**
     * Uses an edited picture instead, for example with parts blacked out. Null when the file cannot be read: the picture from
     * before is still in place then, so do not send it (`includeScreenshot: false`).
     */
    replaceScreenshot(blob: Blob): Promise<Screenshot | null>;
    /** Sends no picture. */
    removeScreenshot(): void;
    /**
     * Frees the memory. `qa.send` does it when the report is sent or waits. Call it yourself when the player cancels, or
     * gives up after the report was refused.
     */
    dispose(): void;
}
/** Facts about the machine and the moment, as sent with reports and errors. */
export interface Context {
    /** ISO time of the capture. */
    capturedAt: string;
    platform?: {
        name?: string;
        os?: string;
        osDetail?: string;
        deviceModel?: string;
        locale?: string;
        browser?: string;
        browserVersion?: string;
    };
    hardware?: {
        cpu?: string;
        cpuThreads?: number;
        gpu?: string;
        rhi?: string;
        ramTotalBytes?: number;
    };
    performance?: {
        averageFps?: number;
        averageFrameMs?: number;
        memoryUsedBytes?: number;
        sessionSeconds?: number;
    };
    display?: {
        resolution?: [width: number, height: number];
        windowMode?: string;
        resolutionScale?: number;
    };
    game?: {
        map?: string;
        player?: {
            location?: Vec3;
            rotation?: Vec3;
        };
    };
    /** The values of the `context` option and of `qa.setContext`. */
    custom?: Values;
}
/** What the player wrote and chose. */
export interface SendOptions {
    /** The player's own words. May be empty. */
    description?: string;
    /** Tag ids of `qa.form.tags`. */
    tags?: string[];
    /** Severity id of `qa.form.severities`. */
    severity?: string | null;
    /** One line. The server writes a title when there is none. */
    title?: string;
    /** Your own fields, shown next to the report. */
    fields?: Values;
    /** Send the picture. Default: true. */
    includeScreenshot?: boolean;
    /** Send the clip. Default: true. */
    includeClip?: boolean;
    /** Send the console log. Default: true. */
    includeLog?: boolean;
    /** How the team can reach the player, for example a Discord name. Shown to the team as the name of the player, 64 characters at most. */
    contact?: string;
    /** Marks the report as a test: hidden from the normal inbox view. Default: false. */
    test?: boolean;
    /** Told while the files upload, from 0 to 1. */
    onProgress?: (fraction: number) => void;
}
/** The report reached the team. */
export interface SentResult {
    state: "sent";
    /** The id this report has on the device. */
    reportId: string;
    /** The number the team sees, for example `"LP-123"`. */
    displayId: string;
    /** Page of the report for the team, or null when the address is not known. */
    url: string | null;
    /** The project's own thank-you text. */
    message: string;
}
/** No connection, or the server is busy: the report waits and is sent later. */
export interface QueuedResult {
    state: "queued";
    reportId: string;
    /** False when this browser gives no storage: the report is lost when the page closes, so tell the player. */
    kept: boolean;
}
/** The server refused the report. The capture is still there: change something and send it again, or dispose of it. */
export interface RejectedResult {
    state: "rejected";
    reportId: string;
    /** Stable code, for example `"feature_disabled"`. */
    code: string;
    /** One sentence for the player. */
    message: string;
}
export type SendResult = SentResult | QueuedResult | RejectedResult;
/** A tag or an answer to choose from. */
export interface Choice {
    id: string;
    label: string;
    color?: string;
    description?: string;
}
/** How bad it is. `level` runs from 1 (trivial) to 5 (blocking). */
export interface Severity extends Choice {
    level: 1 | 2 | 3 | 4 | 5;
}
/** What a feedback form needs: from the project's settings, or built-in defaults until they are known. */
export interface FormInfo {
    /** True once the project's own settings are in use. */
    readonly fromServer: boolean;
    /** False when the project takes no reports right now. */
    readonly enabled: boolean;
    readonly locale: string;
    readonly title: string;
    readonly tags: readonly Choice[];
    readonly tagsRequired: boolean;
    readonly severities: readonly Severity[];
    readonly severityRequired: boolean;
    readonly descriptionLabel: string;
    readonly descriptionPlaceholder: string;
    readonly descriptionRequired: boolean;
    /** False when the project allows no free text, for example in games for children. */
    readonly freeText: boolean;
    readonly contextNote: string;
    readonly submitLabel: string;
    /** Thank-you text; `{displayId}` stands for the number. */
    readonly thanksMessage: string;
    /** What may go with a report. */
    readonly screenshot: boolean;
    readonly clip: boolean;
    readonly log: boolean;
    /** What should be switched on when the form opens. */
    readonly screenshotDefault: boolean;
    readonly clipDefault: boolean;
    readonly logDefault: boolean;
    /** True when players may see what happened to their reports: `qa.myReports()` has answers then. */
    readonly myReports: boolean;
    /** True when testers can sign in. */
    readonly signIn: boolean;
    readonly limits: {
        readonly description: number;
        readonly title: number;
        readonly tags: number;
        /** Longest clip in seconds. */
        readonly clipSeconds: number;
    };
}
/** A report this browser sent, as the player may see it. */
export interface MyReport {
    id: string;
    /** The number the team sees, for example `"LP-123"`. */
    displayId: string;
    status: "received" | "in_progress" | "fixed" | "closed";
    /** Version that brings the fix. */
    fixedInBuild: string | null;
    /** The team's answer to the player. */
    publicNote: string | null;
    /** ISO time of the last change. */
    updatedAt: string;
}
/** What the player allows. */
export interface ConsentChoices {
    /** Error reports are sent by themselves. */
    crash: boolean;
    /** Play data: sessions, frame times, positions, events. */
    telemetry: boolean;
    /** The last seconds are recorded in memory, so a report can carry a clip. */
    media: boolean;
    /** Short surveys may be shown. */
    surveys: boolean;
}
/** The consent record, sent with everything. */
export interface Consent extends ConsentChoices {
    /** Version of the project's text the player answered; 0 when there was none. */
    version: number;
    /** ISO time of the decision. Missing while nobody decided. */
    decidedAt?: string;
    /** Who decided: the SDK's panel, the game, or nobody yet. */
    source: "panel" | "game" | "default";
    /** Legal region the defaults came from. */
    region?: string;
    /** True while the project waits for an answer of the player. */
    required: boolean;
}
/** Texts of the project for its own or the default consent panel. */
export interface ConsentPanel {
    title: string;
    body: string;
    privacyUrl: string | null;
    acceptAllLabel: string;
    rejectAllLabel: string;
    customizeLabel: string;
    /** Choices to start with. */
    defaults: ConsentChoices;
}
/** A signed-in tester of the project. */
export interface Tester {
    id: string;
    name: string;
}
/** A sign-in that waits for the tester's approval on another page or phone. */
export interface SignIn {
    /** Code to show, for example `"WDJB-MJHT"`. */
    readonly userCode: string;
    /** Short address to show as text. */
    readonly verificationUri: string;
    /** Address with the code in it: use it for a link that opens a new tab. */
    readonly verificationUriComplete: string;
    /** The same address as a QR code: the source of an `<svg>`, dark on white with its margin. */
    readonly qr: string;
    /** When the code stops working. */
    readonly expiresAt: Date;
    /** Resolves when the tester approved, or with null when the code expired, was refused or cancelled. */
    wait(): Promise<Tester | null>;
    /** Stops waiting. */
    cancel(): void;
}
/** Moments a survey can wait for. */
export type SurveyTrigger = "manual" | "event" | "session_start" | "session_end" | "map_loaded" | "session_time" | "after_report";
export interface SurveyQuestion {
    id: string;
    type: "rating" | "nps" | "single_choice" | "multi_choice" | "text";
    prompt: string;
    required: boolean;
    /** Lowest and highest rating. `nps` always runs from 0 to 10. */
    min?: number;
    max?: number;
    minLabel?: string;
    maxLabel?: string;
    options?: Choice[];
    /** Most answers of a `multi_choice` question. */
    maxSelections?: number;
    /** Longest text answer. */
    maxLength?: number;
    placeholder?: string;
}
export interface Survey {
    id: string;
    version: number;
    title: string;
    description: string;
    dismissible: boolean;
    questions: SurveyQuestion[];
}
/** One answer: `rating` for rating and nps, `choices` for choices, `text` for text. */
export interface SurveyAnswer {
    questionId: string;
    rating?: number;
    choices?: string[];
    text?: string;
}
/** For your own survey screen. The default screen uses the same calls. */
export interface Surveys {
    /** The survey to show now, or null. The `survey` event says when there is one. */
    readonly next: Survey | null;
    /** Call it when the survey is on the screen, so it is not offered again too soon. */
    shown(survey: Survey): void;
    /** Sends the answers. Resolves with false when the survey is closed by now. */
    answer(survey: Survey, answers: SurveyAnswer[]): Promise<boolean>;
    /** The player closed the survey without answers. */
    dismiss(survey: Survey): void;
}
/** Level of a log line or breadcrumb. */
export type Level = "debug" | "info" | "warning" | "error";
/** Values to fill the form with. */
export type Prefill = Pick<SendOptions, "description" | "tags" | "severity" | "title" | "fields" | "contact" | "test">;
/** Events of `qa.on`. */
export interface EventMap {
    /** A report reached the team, now or later from the queue. */
    sent: SentResult;
    /** A report waits for a connection. */
    queued: QueuedResult;
    /** A report was refused and is not in the queue. */
    failed: RejectedResult;
    /** The project's settings arrived or changed. */
    config: FormInfo;
    /** A tester signed in (or out: null). */
    tester: Tester | null;
    /** A survey is due. */
    survey: Survey;
    /** The consent record changed, or an answer is needed (`consent.required`). `panel` has the project's texts. */
    consent: {
        consent: Consent;
        panel: ConsentPanel | null;
    };
}
/**
 * The running SDK. No call ever throws into the game. An error in one of your own callbacks or listeners is printed to
 * the console, once for each of them, and the SDK goes on without its answer.
 */
export interface EasyQA {
    /** Version of the SDK. */
    readonly version: string;
    /** Opens the default form. Resolves when it closed. Does nothing in the build without the form. */
    open(prefill?: Prefill): Promise<void>;
    /** False leaves the hotkey to the game, for example while a text field inside the canvas is active. True takes it back. */
    setHotkey(on: boolean): void;
    /** For your own form: takes the picture and freezes clip, log and context at this moment. */
    capture(): Promise<Capture>;
    /** Sends a capture. The report is kept on the device first, so closing the page loses nothing. */
    send(capture: Capture, options?: SendOptions): Promise<SendResult>;
    /** Tags, severities, labels and limits for a feedback form. */
    readonly form: FormInfo;
    /** Reports that wait for a connection. */
    readonly pending: number;
    /** Status of the reports this browser sent. Empty when the project does not show it to players. */
    myReports(): Promise<MyReport[]>;
    /** Tells EasyQA that another map, level or zone is loaded. */
    setMap(name: string, loadMs?: number): void;
    /** Position of the player, when the `positions` option is not used. `yaw` in degrees. */
    setPosition(x: number, y: number, z: number, yaw?: number): void;
    /** Adds a value to the context of every report and error. `undefined` removes it. */
    setContext(key: string, value: Value | undefined): void;
    /** Sets or clears who is playing. */
    setPlayer(player: Player | null): void;
    /** Records an event of your own. Names use `a-z`, digits, `_`, `.`, `:` and `-`. Needs consent for play data. */
    track(name: string, props?: Record<string, string | number | boolean>, where?: {
        map?: string;
        pos?: Vec3;
    }): void;
    /** Records where and why the player died. */
    trackDeath(death: {
        cause?: string;
        pos?: Vec3;
        map?: string;
    }): void;
    /** Leaves a note for the timeline of the next report or error. */
    breadcrumb(category: string, message: string, data?: Values, level?: Level): void;
    /** Writes a line to the log that goes with reports, without printing it. */
    log(level: Level, category: string, message: string): void;
    /** Sends an error you caught. */
    captureError(error: unknown, options?: {
        handled?: boolean;
    }): void;
    /** What the player allows. */
    readonly consent: Consent;
    /** Stores the player's decision. Choices you leave out keep their value. */
    setConsent(choices: Partial<ConsentChoices>): void;
    /** Opens the default consent panel, for a "Privacy" entry in your settings. */
    askConsent(): Promise<void>;
    /** Removes everything the SDK stored on this device and signs the tester out. */
    forget(): Promise<void>;
    /** Starts a tester sign-in. Null when the project has none or the server cannot be reached. */
    signIn(): Promise<SignIn | null>;
    /** The signed-in tester, or null. */
    readonly tester: Tester | null;
    /** Signs the tester out. */
    signOut(): Promise<void>;
    /** Offers a survey for this moment: `"manual"` or the name of an event. Resolves with the survey that is due, or null. */
    checkSurveys(trigger?: string): Promise<Survey | null>;
    readonly surveys: Surveys;
    /** Listens to an event. Returns a function that stops listening. */
    on<K extends keyof EventMap>(event: K, listener: (value: EventMap[K]) => void): () => void;
    /** Sends what waits, now. */
    flush(): Promise<void>;
    /** Stops the SDK and gives everything back. After that `EasyQA.init` makes a new instance. */
    dispose(): void;
}
