import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/locations/data/locations_repository.dart';
import 'package:mocktail/mocktail.dart';

class MockLocationsRepository extends Mock implements LocationsRepository {}

UserLocation testLocation({
  String id = 'loc-1',
  String name = 'Home farm',
  bool isDefault = true,
  String city = 'Kandy',
  String district = 'Kandy',
  String province = 'Central',
  double latitude = 7.29,
  double longitude = 80.63,
}) => UserLocation.fromJson({
  'id': id,
  'name': name,
  'address': '12 Temple Road, $city, $district District, Sri Lanka',
  'addressLine1': '12 Temple Road',
  'addressLine2': null,
  'city': city,
  'district': district,
  'province': province,
  'country': 'Sri Lanka',
  'latitude': latitude,
  'longitude': longitude,
  'placeId': null,
  'isDefault': isDefault,
  'createdAt': '2026-01-01T00:00:00.000Z',
  'updatedAt': '2026-01-01T00:00:00.000Z',
});

/// Two provinces, three districts and four cities.
SriLankaRegions testRegions() => SriLankaRegions.fromJson({
  'country': 'Sri Lanka',
  'provinces': [
    {'id': 1, 'name': 'Central'},
    {'id': 2, 'name': 'Western'},
  ],
  'districts': [
    {'id': 10, 'provinceId': 1, 'name': 'Kandy'},
    {'id': 11, 'provinceId': 1, 'name': 'Nuwara Eliya'},
    {'id': 20, 'provinceId': 2, 'name': 'Colombo'},
  ],
  'cities': [
    {
      'id': 100,
      'districtId': 10,
      'postcode': null,
      'name': 'Kandy',
      'lat': 7.29,
      'lng': 80.63,
    },
    {
      'id': 101,
      'districtId': 10,
      'postcode': null,
      'name': 'Peradeniya',
      'lat': 7.27,
      'lng': 80.6,
    },
    {
      'id': 110,
      'districtId': 11,
      'postcode': null,
      'name': 'Nuwara Eliya',
      'lat': 6.97,
      'lng': 80.78,
    },
    {
      'id': 200,
      'districtId': 20,
      'postcode': null,
      'name': 'Colombo',
      'lat': 6.93,
      'lng': 79.85,
    },
  ],
});
