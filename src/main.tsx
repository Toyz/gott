import { LoomElement, app, component, css, styles } from "@toyz/loom";
import { LoomOutlet, LoomRouter } from "@toyz/loom/router";
import "./global.css";
import { flood } from "./tokens";
import "./ui/find";
import "./ui/gate";

void LoomOutlet;

const look = css`
  :host, loom-outlet { display: block; }
`;

@component("gott-app")
@styles(look)
class GottApp extends LoomElement {
  update() {
    return <loom-outlet></loom-outlet>;
  }
}
void GottApp;

flood(3);
app.use(new LoomRouter({ mode: "hash" }));
app.start();
