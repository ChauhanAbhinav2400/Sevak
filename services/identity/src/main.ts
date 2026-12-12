import { serve } from "../../../packages/runtime/server";
import { Controller } from "./controller";
import { events } from "./events";
export const ready = serve("identity", 4101, Controller, events);
