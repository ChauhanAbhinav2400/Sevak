import { serve } from "../../../packages/runtime/server";
import { Controller } from "./controller";
import { events } from "./events";
void serve("trust-safety", 4108, Controller, events);
