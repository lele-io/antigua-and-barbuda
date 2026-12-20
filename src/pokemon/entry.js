// pokemon.html entry: Pokémon Season playtest page. Like lab.html / island.html: on the live site only browsers holding the dev key get in.
import "./pokemon.css";
if (!import.meta.env.DEV && !localStorage.getItem("otc.devKey")) {
  document.body.innerHTML = '<div class="pk-closed">Pokémon Season playtest: this page needs the dev key.</div>';
} else {
  import("./page.js");
}
