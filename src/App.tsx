import { SmoothScroll } from './components/SmoothScroll';
import { FilmGrain } from './components/chrome/FilmGrain';
import { CornerChrome } from './components/chrome/CornerChrome';
import { Act01Intro } from './components/acts/Act01Intro';
import { Act02Eye } from './components/acts/Act02Eye';
import { Act03Horizon } from './components/acts/Act03Horizon';
import { Act04Gallery } from './components/acts/Act04Gallery';
import { Act05Outro } from './components/acts/Act05Outro';

export function App() {
  return (
    <SmoothScroll>
      <FilmGrain />
      <CornerChrome totalActs={5} />
      <main className="relative w-full bg-black text-white">
        <Act01Intro />
        <Act02Eye />
        <Act03Horizon />
        <Act04Gallery />
        <Act05Outro />
      </main>
    </SmoothScroll>
  );
}

export default App;
