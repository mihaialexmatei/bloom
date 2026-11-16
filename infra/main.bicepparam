using 'main.bicep'

// Poland Central refused Standard_B1ms with SkuNotAvailable on 16 Nov 2026; Italy North is also an
// allowed EU region.
param postgresLocation = 'italynorth'

param postgresAdmin = {
  objectId: '39a4488b-6468-4fbd-95ab-e92c402994f6'
  login: 'mihai.matei@student.howest.be'
}

param models = [
  { name: 'gpt-4.1-mini', version: '2025-04-14', capacity: 50 }
  { name: 'gpt-4.1-nano', version: '2025-04-14', capacity: 50 }
  { name: 'text-embedding-3-small', version: '1', capacity: 50 }
]

param budget = {
  amount: 25
  startDate: '2026-11-01'
  contactEmails: ['mihai.matei@student.howest.be']
}
