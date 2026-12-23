// The provider rejected the studio's keys (as opposed to being down).
export class KeysRefused extends Error {
  constructor() {
    super("keys_refused");
    this.name = "KeysRefused";
  }
}
