import { ready as identity } from "../services/identity/src/main";
import { ready as bazaar } from "../services/bazaar/src/main";
import { ready as order } from "../services/order/src/main";
import { ready as geospatial } from "../services/geospatial/src/main";
import { ready as ride } from "../services/ride/src/main";
import { ready as delivery } from "../services/delivery/src/main";
import { ready as notification } from "../services/notification/src/main";
import { ready as trustSafety } from "../services/trust-safety/src/main";
import { ready as gateway } from "../apps/api-gateway/src/main";

void Promise.all([
  identity,
  bazaar,
  order,
  geospatial,
  ride,
  delivery,
  notification,
  trustSafety,
  gateway,
]).then(() => console.log("SEVAK application services are ready"));
