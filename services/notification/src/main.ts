import { serve } from "../../../packages/runtime/server";
import { Controller } from "./controller";
import { events } from "./events";
export const ready = serve("notification", 4107, Controller, events);
