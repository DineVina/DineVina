import type { PartnerDish, PartnerMenuCategory } from '@dinevina/shared'
import PartnerDishRow from './PartnerDishRow'

export default function PartnerMenuList({
  categories,
  saving,
  confirmDeleteId,
  onToggleAvailability,
  onEdit,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: {
  categories: PartnerMenuCategory[]
  saving: boolean
  confirmDeleteId: string | null
  onToggleAvailability: (dish: PartnerDish) => void
  onEdit: (dish: PartnerDish) => void
  onRequestDelete: (dish: PartnerDish) => void
  onConfirmDelete: (dish: PartnerDish) => void
  onCancelDelete: () => void
}) {
  return (
    <div className="menu-category-list">
      {categories.map((cat) => (
        <section className="menu-category-group" key={cat.category_name}>
          <h4 className="menu-category-title">
            <span>{cat.category_name}</span> <small>{cat.dishes.length} món</small>
          </h4>
          <div className="record-list compact">
            {cat.dishes.map((dish) => (
              <PartnerDishRow
                key={dish.id}
                dish={dish}
                saving={saving}
                confirmingDelete={confirmDeleteId === dish.id}
                onToggleAvailability={onToggleAvailability}
                onEdit={onEdit}
                onRequestDelete={onRequestDelete}
                onConfirmDelete={onConfirmDelete}
                onCancelDelete={onCancelDelete}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
