// pokeseason.html entry: Rally Riot: Pokémon Season. While it is a playtest, the live site only lets in browsers holding the dev key
// (same rule as pokemon.html / lab.html).
import "../../pokemon/pokemon.css";
import "./season.css";
if (!import.meta.env.DEV && !localStorage.getItem("otc.devKey")) {
  document.body.innerHTML = '<div class="ps-closed">Pokémon Season playtest: this page needs the dev key.</div>';
} else {
  import("./page.js");
}
