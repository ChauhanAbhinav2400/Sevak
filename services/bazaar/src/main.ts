import { serve } from "../../../packages/runtime/server";
import { Controller } from "./controller";
import { events } from "./events";
export const ready = serve("bazaar", 4102, Controller, events);
