export class MaskingSessionService {
  public maskingSessionMap: string[] = [];

  constructor() {}

  public setMasking(arryKeyName: string[] = []): void {
    this.maskingSessionMap = arryKeyName.filter((value) => value.toLowerCase() !== "body").concat();
  }

  public getMasking(params: any = {}) {
    if (this.isObject(params) && Object.keys(params).length > 0 && this.maskingSessionMap.length > 0) {
      const maskJsonBody = (obj: string) =>
        this.maskingSessionMap.reduce((value, key) => {
          if (new RegExp(`${key}=[A-Za-z0-9-_.]*`, "gmi").test(value)) {
            return value.replace(/\\/g, "").replace(new RegExp(`${key}=[A-Za-z0-9-_.]*`, "gmi"), `${key}=*****`);
          }
          return value.replace(/\\/g, "").replace(new RegExp(`(${key}:|"${key}":|\\"${key}\\":)[^{,}]*`, "gmi"), `"${key}":"*****"`);
        }, obj);

      const maskedParams = JSON.stringify(params, (key, value) => {
        if (typeof value === "string" && value.includes("{") && value.includes("}")) {
          return maskJsonBody(value);
        }

        const foundKey = this.maskingSessionMap.find((element) => element === key);
        if (foundKey && typeof value !== "object") {
          value = "*****";
        }
        return value;
      });

      return JSON.parse(maskedParams);
    } else {
      return params;
    }
  }

  public isObject(value: any) {
    return value instanceof Object || Array.isArray(value) ? true : false;
  }
}
