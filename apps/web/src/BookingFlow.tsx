import { useState } from 'react'
import type { ComponentProps } from 'react'
import { ReservationDialog, localizeAddress, localizeDistrict } from '@dinevina/shared'
import type { BookingLocation } from '@dinevina/shared'
import BookingModal from './BookingModal'
import type { BookingCriteria } from './BookingModal'
import type { DemoLocation } from './branchBookingDemo'
import { useT } from './i18n'

type BookingFlowProps = Omit<ComponentProps<typeof BookingModal>, 'venue' | 'demoSlots' | 'onFindOther' | 'onChangeBranch'> & {
  venue: BookingLocation
  demoLocations?: readonly DemoLocation[]
  onFindOther: (criteria: BookingCriteria, venueId: string) => void
}

export default function BookingFlow({ venue, demoLocations, initialCriteria, onFindOther, ...props }: BookingFlowProps) {
  const { locale, t } = useT()
  const [selected, setSelected] = useState<BookingLocation | null>(() => demoLocations ? null : venue)
  const [criteria, setCriteria] = useState(initialCriteria)

  if (selected) {
    return (
      <BookingModal
        {...props}
        key={selected.id}
        venue={selected}
        initialCriteria={criteria}
        demoSlots={demoLocations?.find((location) => location.id === selected.id)?.slots}
        onFindOther={(nextCriteria) => onFindOther(nextCriteria, selected.id)}
        onChangeBranch={demoLocations ? (nextCriteria) => {
          setCriteria(nextCriteria)
          setSelected(null)
        } : undefined}
      />
    )
  }

  return (
    <ReservationDialog label={t('booking.chooseBranchLabel')} className="feature-modal compact-modal" onClose={props.onClose}>
      <header className="feature-modal-header">
        <h2>{t('booking.chooseBranchTitle')}</h2>
        <p>{t('booking.chooseBranchDemo')}</p>
      </header>
      <div className="feature-modal-body booking-locations">
        <ul>
          {demoLocations?.map((location) => (
            <li key={location.id}>
              <button type="button" onClick={() => setSelected(location)}>
                <b>{location.name}</b>
                <span>{location.address ? localizeAddress(location.address, locale) : localizeDistrict(location.area, locale)}</span>
                <span>{location.hours}</span>
                <span className="booking-location-arrow" aria-hidden="true">›</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </ReservationDialog>
  )
}
