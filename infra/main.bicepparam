using 'main.bicep'

param postgresLocation = 'norwayeast'

param postgresAdmin = {
  objectId: '39a4488b-6468-4fbd-95ab-e92c402994f6'
  login: 'mihai.matei@student.howest.be'
}

param models = [
  { name: 'gpt-4.1-mini', version: '2025-04-14', capacity: 200 }
  { name: 'gpt-4.1-nano', version: '2025-04-14', capacity: 100 }
  { name: 'text-embedding-3-small', version: '1', capacity: 150 }
]

param budget = {
  amount: 25
  startDate: '2026-11-01'
  contactEmails: ['mihai.matei@student.howest.be']
}

param developerIds = ['22da3402-f316-45f4-ae47-5f12137c2d95'] // Ada López González (Howest)
