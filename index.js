import minimist from "minimist";
import { nanoid } from "nanoid";
import semver from "semver";

export function options(args) {
  return { ...minimist(args), id: nanoid(8), isNew: semver.gt("2.0.0", "1.0.0") };
}
