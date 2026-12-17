import {
  buildNotificationContent,
  getNotificationPermission,
  pickFreshMessages,
  shouldShowDesktopNotification,
  showChatNotifications,
} from "./chatNotifications";

describe("shouldShowDesktopNotification", () => {
  it("needs granted permission", () => {
    expect(shouldShowDesktopNotification({ permission: "default", hidden: true, focused: false })).toBe(false);
    expect(shouldShowDesktopNotification({ permission: "denied", hidden: true, focused: false })).toBe(false);
  });

  it("notifies when the tab is hidden or the window is not focused", () => {
    expect(shouldShowDesktopNotification({ permission: "granted", hidden: true, focused: true })).toBe(true);
    expect(shouldShowDesktopNotification({ permission: "granted", hidden: false, focused: false })).toBe(true);
  });

  it("stays quiet while the user is looking at the tab", () => {
    expect(shouldShowDesktopNotification({ permission: "granted", hidden: false, focused: true })).toBe(false);
  });
});

describe("pickFreshMessages", () => {
  const list = [
    { id: 1, is_mine: false },
    { id: 2, is_mine: true },
    { id: 3, is_mine: false },
  ];
  it("keeps only others' messages newer than the previous max", () => {
    expect(pickFreshMessages(list, 1).map((m) => m.id)).toEqual([3]);
  });
  it("returns nothing when there are no new messages", () => {
    expect(pickFreshMessages(list, 3)).toEqual([]);
  });
});

describe("buildNotificationContent", () => {
  it("uses the brand title, sender + preview body and a per-message tag", () => {
    expect(buildNotificationContent({ id: 9, sender: { name: "Ali" }, body: "hello" })).toEqual({
      title: "Narvi Maritime",
      body: "Ali: hello",
      tag: "chat-9",
    });
  });
  it("shows attachment name when there is no text", () => {
    const c = buildNotificationContent({
      id: 4,
      sender: { name: "Sara" },
      body: "",
      attachment: { name: "a.pdf", mimetype: "application/pdf" },
    });
    expect(c.body).toBe("Sara: 📎 a.pdf");
  });
});

describe("Notification API", () => {
  const original = window.Notification;
  afterEach(() => {
    window.Notification = original;
  });

  it("reports unsupported when the API is missing", () => {
    delete window.Notification;
    expect(getNotificationPermission()).toBe("unsupported");
    expect(showChatNotifications([{ id: 1, sender: { name: "A" }, body: "x" }])).toEqual([]);
  });

  it("shows at most 3 newest notifications and wires the click", () => {
    const created = [];
    window.Notification = function (title, opts) {
      this.title = title;
      this.opts = opts;
      this.close = jest.fn();
      created.push(this);
    };
    window.Notification.permission = "granted";
    window.focus = jest.fn();
    const onClick = jest.fn();
    const msgs = [1, 2, 3, 4].map((id) => ({ id, sender: { name: `U${id}` }, body: `m${id}` }));
    showChatNotifications(msgs, onClick);
    expect(created.map((n) => n.opts.body)).toEqual(["U2: m2", "U3: m3", "U4: m4"]);
    expect(created[0].title).toBe("Narvi Maritime");
    expect(created[0].opts.icon).toBeTruthy();
    created[0].onclick();
    expect(onClick).toHaveBeenCalledWith(msgs[1]);
    expect(created[0].close).toHaveBeenCalled();
  });
});

describe("notification switch", () => {
  it("stays quiet when the user turned the bell off", () => {
    expect(
      shouldShowDesktopNotification({ permission: "granted", enabled: false, hidden: true, focused: false })
    ).toBe(false);
  });
});
