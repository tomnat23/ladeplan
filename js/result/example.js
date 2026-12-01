// „Wczytaj przykład” (E5): fikcyjne zlecenie z data/examples/ → pozycje zlecenia w kształcie z E3.
// Wymiary z bazy aut (masa maks. – wariant ostrożny, jak w imporcie).
export function pozycjeZPrzykladu(przyklad, cars) {
  return przyklad.auta.map((a) => {
    const c = cars.find((x) => x.id === a.carId);
    if (!c) throw new Error(`przykład: brak modelu ${a.carId} w cars.json`);
    return {
      carId: c.id,
      marka: c.marka,
      model: c.model,
      generacja: c.generacja ?? '',
      dlugosc_mm: c.dlugosc_mm,
      szerokosc_mm: c.szerokosc_mm,
      wysokosc_mm: c.wysokosc_mm,
      masa_kg: c.masa_max_kg,
      postoj: a.postoj,
      trasa: a.trasa ?? 1,
      ilosc: a.ilosc ?? 1,
      relingi: false,
      box: false,
      niejezdne: false,
      uwagi: '',
      zrodlo_danych: 'baza',
      szacunkowe: c.zweryfikowane === false,
      nadpisane: [],
    };
  });
}
