import { Search, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Product } from '../../types/pos';

interface ProductSearchInputProps {
  products: Product[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
}

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Campo de búsqueda con la lista de productos integrada debajo. */
export function ProductSearchInput({ products, value, onChange, ariaLabel }: ProductSearchInputProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const query = normalize(value.trim().replace(/^#/, ''));
  // Con un producto ya elegido se vuelve a mostrar toda la lista para cambiarlo.
  const isChosen = products.some((p) => normalize(p.name) === query);
  const matches = products.filter(
    (p) => !query || isChosen || normalize(`${p.name} ${p.sku}`).includes(query)
  );

  const choose = (product: Product) => {
    onChange(product.name);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (!matches.length) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const next = active < 0 && step < 0 ? matches.length - 1 : (active + step + matches.length) % matches.length;
      setActive(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && open && matches[active]) {
      e.preventDefault();
      choose(matches[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div className="relative w-full sm:w-80">
      <Search
        className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      />
      <input
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        placeholder="Escribe el nombre o código del producto"
        className="w-full pl-9 pr-8 py-1.5 text-xs min-h-[34px] bg-white border border-[#D1D5DB] rounded-lg text-[#18181B] focus:outline-none focus:border-[#F26B21] focus:ring-2 focus:ring-[#F26B21]/15"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Limpiar búsqueda"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#18181B] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
      {open && (
        <ul
          id={listId}
          role="listbox"
          // Evita que el campo pierda el foco al tocar la lista.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-30 top-full mt-1.5 w-full max-h-72 overflow-y-auto p-1.5 bg-white border border-[#E5E7EB] rounded-2xl shadow-[0_16px_40px_-8px_rgba(24,24,27,0.18)]"
        >
          {matches.length === 0 && (
            <li className="px-3 py-4 text-center text-xs text-[#6B7280]">No se encontraron productos</li>
          )}
          {matches.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onClick={() => choose(p)}
              onMouseEnter={() => setActive(i)}
              className={`px-3 py-2 rounded-xl flex items-center gap-2 text-xs cursor-pointer ${
                i === active ? 'bg-[#FFF3EC] text-[#C2410C]' : 'text-[#374151]'
              }`}
            >
              <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono rounded bg-[#F3F4F6] text-[#4B5563] shrink-0">
                #{p.sku}
              </span>
              <span className="font-semibold">{p.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
