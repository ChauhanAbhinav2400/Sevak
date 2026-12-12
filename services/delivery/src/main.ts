import { maintainDelivery } from "./maintenance";
import { serve } from "../../../packages/runtime/server";
import { Controller } from "./controller";
import { events } from "./events";
export const ready = serve("delivery", 4106, Controller, events, maintainDelivery);
