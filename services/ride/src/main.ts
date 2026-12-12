import { maintainRides } from "./maintenance";
import { serve } from "../../../packages/runtime/server";
import { Controller } from "./controller";
import { events } from "./events";
export const ready = serve("ride", 4105, Controller, events, maintainRides);
