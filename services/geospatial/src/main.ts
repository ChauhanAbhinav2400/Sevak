import { serve } from "../../../packages/runtime/server";
import { Controller } from "./controller";
import { events } from "./events";
export const ready = serve("geospatial", 4104, Controller, events);
