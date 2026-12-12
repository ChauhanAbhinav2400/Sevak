import { serve } from "../../../packages/runtime/server";
import { Controller } from "./controller";
import { events } from "./events";
void serve("order", 4103, Controller, events);
