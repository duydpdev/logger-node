export class MaskingSessionService {
  public maskingSessionMap: string[] = [];

  private escapeRegExp(text: string): string {
    return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  }

  public setMasking(arrayKeyName: string[] = []): void {
    this.maskingSessionMap = arrayKeyName.filter((value) => value.toLowerCase() !== "body");
  }

  public getMasking(params: unknown = {}) {
    if (this.isObject(params) && Object.keys(params).length > 0 && this.maskingSessionMap.length > 0) {
      const maskJsonBody = (obj: string) =>
        this.maskingSessionMap.reduce((value, key) => {
          const escapedKey = this.escapeRegExp(key);
          if (new RegExp(`${escapedKey}=[A-Za-z0-9-_.]*`, "gmi").test(value)) {
            return value.replaceAll("\\", "").replaceAll(new RegExp(`${escapedKey}=[A-Za-z0-9-_.]*`, "gmi"), `${key}=*****`);
          }
          return value
            .replaceAll("\\", "")
            .replaceAll(new RegExp(String.raw`(${escapedKey}:|"${escapedKey}":|\"${escapedKey}\":)[^{,}]*`, "gmi"), `"${key}":"*****"`);
        }, obj);

      const maskedParams = JSON.stringify(params, (key, value) => {
        if (typeof value === "string" && value.includes("{") && value.includes("}")) {
          return maskJsonBody(value);
        }

        const foundKey = this.maskingSessionMap.find((element) => element === key);
        if (foundKey && typeof value !== "object") {
          return "*****";
        }
        return value;
      });

      return JSON.parse(maskedParams);
    }
    return params;
  }

  public isObject(value: unknown): value is Record<string, unknown> {
    return value instanceof Object || Array.isArray(value);
  }
}
