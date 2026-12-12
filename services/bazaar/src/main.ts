import { serve } from "../../../packages/runtime/server";
import { Controller } from "./controller";
import { events } from "./events";
void serve("bazaar", 4102, Controller, events);
