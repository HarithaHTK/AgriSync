import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/confirm_sheet.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/features/locations/application/locations_controller.dart';
import 'package:agrisync/features/locations/presentation/pin_map.dart';
import 'package:agrisync/features/weather/data/phone_position.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Adds a location, or with [id] changes, makes default or deletes one.
class LocationFormScreen extends ConsumerWidget {
  const LocationFormScreen({this.id, super.key});

  final String? id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final id = this.id;
    if (id == null) return _withRegions(l10n.addLocation, null);
    return ItemLoader<UserLocation>(
      title: l10n.editLocation,
      items: ref.watch(locationsProvider),
      matches: (location) => location.id == id,
      onRetry: () => ref.invalidate(locationsProvider),
      goneMessage: l10n.locationGone,
      backLabel: l10n.backToLocations,
      listPath: '/locations',
      builder: (context, location) => _withRegions(l10n.editLocation, location),
    );
  }

  Widget _withRegions(String title, UserLocation? location) => Consumer(
    builder: (context, ref, _) {
      final l10n = AppLocalizations.of(context);
      return switch (ref.watch(regionsProvider)) {
        AsyncValue(value: final regions?) => _LocationForm(
          title: title,
          regions: regions,
          location: location,
        ),
        AsyncValue(:final error?) => Scaffold(
          appBar: AppBar(title: Text(title)),
          body: ErrorState(
            message: [
              l10n.regionsFailed,
              ...AppFailure.from(error).messages(l10n),
            ].join('\n'),
            onRetry: () => ref.invalidate(regionsProvider),
          ),
        ),
        _ => Scaffold(
          appBar: AppBar(title: Text(title)),
          body: const LoadingRows(count: 3),
        ),
      };
    },
  );
}

class _LocationForm extends ConsumerStatefulWidget {
  const _LocationForm({
    required this.title,
    required this.regions,
    required this.location,
  });

  final String title;
  final Regions regions;
  final UserLocation? location;

  @override
  ConsumerState<_LocationForm> createState() => _LocationFormState();
}

class _LocationFormState extends ConsumerState<_LocationForm> {
  late final _name = TextEditingController(text: widget.location?.name);
  late final _line1 = TextEditingController(
    text: widget.location?.addressLine1,
  );
  late final _line2 = TextEditingController(
    text: widget.location?.addressLine2,
  );
  String? _province;
  String? _district;
  String? _city;
  Pin? _pin;

  /// Why the phone's position couldn't be used.
  String? _positionNote;
  bool _showSettings = false;
  bool _locating = false;

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  Regions get _regions => widget.regions;

  @override
  void initState() {
    super.initState();
    final location = widget.location;
    if (location == null) return;
    _pin = (
      lat: location.latitude.toDouble(),
      lng: location.longitude.toDouble(),
    );
    // Kept only if they are in the lists, which the dropdowns need.
    if (_regions.provinces.any((p) => p.name == location.province)) {
      _province = location.province;
    }
    if (_regions
        .districtsOf(_province)
        .any((d) => d.name == location.district)) {
      _district = location.district;
    }
    if (_regions.citiesOf(_district).any((c) => c.name == location.city)) {
      _city = location.city;
    }
  }

  @override
  void dispose() {
    _name.dispose();
    _line1.dispose();
    _line2.dispose();
    super.dispose();
  }

  /// Puts the pin somewhere and suggests the city closest to it.
  void _placePin(Pin pin) {
    final place = _regions.nearest(pin.lat, pin.lng);
    setState(() {
      _pin = pin;
      if (place != null) {
        _province = place.province;
        _district = place.district;
        _city = place.city;
      }
    });
  }

  Future<void> _useHere() async {
    final l10n = AppLocalizations.of(context);
    final position = ref.read(phonePositionProvider);
    setState(() {
      _locating = true;
      _positionNote = null;
      _showSettings = false;
    });
    final answer = await position.ask();
    final here = answer == PositionAnswer.allowed
        ? await position.ifAllowed(fresh: true)
        : null;
    if (!mounted) return;
    setState(() {
      _locating = false;
      _showSettings = answer == PositionAnswer.blocked;
      _positionNote = switch (answer) {
        PositionAnswer.allowed => here == null ? l10n.locationNotFound : null,
        PositionAnswer.denied => l10n.locationDenied,
        PositionAnswer.blocked => l10n.locationBlocked,
        PositionAnswer.locationOff => l10n.locationOff,
      };
    });
    if (here != null) _placePin(here);
  }

  void _chooseCity(String? name) {
    final city = _regions.city(name, _district);
    final (lat, lng) = (city?.lat, city?.lng);
    setState(() {
      _city = name;
      // Without a map, or before the pin is placed, the city's centre is the
      // place.
      final noMap = !ref.read(mapsEnabledProvider);
      if (lat != null && lng != null && (noMap || _pin == null)) {
        _pin = (lat: lat.toDouble(), lng: lng.toDouble());
      }
    });
  }

  String? _typed(TextEditingController field) {
    final text = field.text.trim();
    return text.isEmpty ? null : text;
  }

  Future<void> _save() async {
    final l10n = AppLocalizations.of(context);
    final name = _typed(_name);
    final line1 = _typed(_line1);
    final line2 = _typed(_line2);
    final (province, district, city, pin) = (_province, _district, _city, _pin);
    final missing = [
      if (name == null) l10n.enterLocationName,
      if (line1 == null) l10n.enterAddress,
      if (province == null || district == null || city == null) l10n.chooseCity,
      if (pin == null) l10n.choosePlace,
    ];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;

    final messenger = ScaffoldMessenger.of(context);
    FocusScope.of(context).unfocus();
    final address = buildAddress(
      line1: line1!,
      line2: line2,
      city: city,
      district: district,
      country: _regions.all.country,
    );
    final controller = ref.read(locationControllerProvider.notifier);
    final location = widget.location;
    final bool saved;
    if (location == null) {
      saved = await controller.create(
        CreateLocationRequest(
          name: name!,
          address: address,
          addressLine1: line1,
          addressLine2: line2 == null ? null : (value: line2),
          city: city!,
          district: district!,
          province: province!,
          latitude: pin!.lat,
          longitude: pin.lng,
        ),
      );
    } else {
      final moved =
          pin!.lat != location.latitude || pin.lng != location.longitude;
      saved = await controller.update(
        location.id,
        UpdateLocationRequest(
          name: name,
          address: address,
          addressLine1: line1,
          addressLine2: (value: line2),
          city: city,
          district: district,
          province: province,
          latitude: pin.lat,
          longitude: pin.lng,
          // Google's place no longer matches a pin that was moved.
          placeId: moved ? (value: null) : null,
        ),
      );
    }
    if (!saved || !mounted) return;
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          location == null ? l10n.locationAdded : l10n.locationSaved,
        ),
      ),
    );
    context.pop();
  }

  Future<void> _makeDefault(UserLocation location) async {
    final l10n = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final done = await ref
        .read(locationControllerProvider.notifier)
        .makeDefault(location.id);
    if (!done || !mounted) return;
    messenger.showSnackBar(
      SnackBar(content: Text(l10n.defaultLocationChanged(name: location.name))),
    );
    context.pop();
  }

  Future<void> _delete(UserLocation location) async {
    final l10n = AppLocalizations.of(context);
    final confirmed = await showConfirmSheet(
      context,
      title: l10n.deleteLocationTitle(name: location.name),
      facts: [
        location.address,
        l10n.deleteLocationFact,
        if (location.isDefault) l10n.deleteDefaultFact,
      ],
      confirmLabel: l10n.deleteLocation,
      danger: true,
    );
    if (!confirmed || !mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    final done = await ref
        .read(locationControllerProvider.notifier)
        .delete(location.id);
    if (!done || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.locationDeleted)));
    context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final send = ref.watch(locationControllerProvider);
    final enabled = !send.busy;
    final mapsEnabled = ref.watch(mapsEnabledProvider);
    final location = widget.location;

    return ActionScaffold(
      title: widget.title,
      actions: [
        AppButton.primary(
          label: location == null ? l10n.addLocation : l10n.saveChanges,
          busy: send.busy,
          onPressed: () => unawaited(_save()),
        ),
      ],
      children: [
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: Space.lg,
          children: [
            FormErrors(
              messages: _missing.isNotEmpty
                  ? _missing
                  : send.failure?.messages(l10n) ?? const [],
            ),
            LabeledField(
              label: l10n.locationNameLabel,
              child: TextField(
                controller: _name,
                enabled: enabled,
                maxLength: 100,
                textCapitalization: TextCapitalization.words,
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(
                  counterText: '',
                  hintText: l10n.locationNameHint,
                ),
              ),
            ),
            _place(context, mapsEnabled: mapsEnabled, enabled: enabled),
            _dropdown(
              label: l10n.provinceLabel,
              value: _province,
              names: [for (final p in _regions.provinces) p.name],
              onChanged: enabled
                  ? (name) => setState(() {
                      _province = name;
                      _district = null;
                      _city = null;
                    })
                  : null,
            ),
            _dropdown(
              label: l10n.districtLabel,
              value: _district,
              names: [for (final d in _regions.districtsOf(_province)) d.name],
              onChanged: enabled
                  ? (name) => setState(() {
                      _district = name;
                      _city = null;
                    })
                  : null,
            ),
            _dropdown(
              label: l10n.cityLabel,
              value: _city,
              names: [for (final c in _regions.citiesOf(_district)) c.name],
              onChanged: enabled ? _chooseCity : null,
            ),
            LabeledField(
              label: l10n.addressLine1Label,
              child: TextField(
                controller: _line1,
                enabled: enabled,
                maxLength: 150,
                textCapitalization: TextCapitalization.words,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(counterText: ''),
              ),
            ),
            LabeledField(
              label: l10n.addressLine2Label,
              optional: true,
              child: TextField(
                controller: _line2,
                enabled: enabled,
                maxLength: 150,
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(counterText: ''),
              ),
            ),
            if (location != null) ...[
              const SizedBox(height: Space.sm),
              if (!location.isDefault)
                AppButton.secondary(
                  label: l10n.makeDefaultLocation,
                  onPressed: enabled
                      ? () => unawaited(_makeDefault(location))
                      : null,
                ),
              AppButton.danger(
                label: l10n.deleteLocation,
                onPressed: enabled ? () => unawaited(_delete(location)) : null,
              ),
            ],
          ],
        ),
      ],
    );
  }

  /// The map with its pin, or a note when this build has no map, and the
  /// button that uses the phone's position.
  Widget _place(
    BuildContext context, {
    required bool mapsEnabled,
    required bool enabled,
  }) {
    final l10n = AppLocalizations.of(context);
    final colors = context.colors;
    final note = _positionNote;
    return LabeledField(
      label: l10n.locationMapLabel,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: Space.sm,
        children: [
          if (mapsEnabled) ...[
            PinMap(pin: _pin, onPin: enabled ? _placePin : null),
            Text(
              l10n.locationMapHelp,
              style: AppText.small.copyWith(color: colors.textMuted),
            ),
          ] else
            Text(
              l10n.locationNoMap,
              style: AppText.small.copyWith(color: colors.textMuted),
            ),
          AppButton.secondary(
            label: l10n.locationUseHere,
            busy: _locating,
            onPressed: enabled ? () => unawaited(_useHere()) : null,
          ),
          if (note != null)
            Semantics(liveRegion: true, child: Text(note, style: AppText.body)),
          if (_showSettings)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(
                onPressed: () =>
                    unawaited(ref.read(phonePositionProvider).openSettings()),
                child: Text(l10n.openPhoneSettings),
              ),
            ),
        ],
      ),
    );
  }

  Widget _dropdown({
    required String label,
    required String? value,
    required List<String> names,
    required ValueChanged<String?>? onChanged,
  }) => LabeledField(
    label: label,
    child: DropdownButtonFormField<String>(
      // A new field when the value is set from elsewhere, such as the pin.
      key: ValueKey('$label $value'),
      initialValue: value,
      isExpanded: true,
      items: [
        for (final name in names)
          DropdownMenuItem(value: name, child: Text(name)),
      ],
      onChanged: names.isEmpty ? null : onChanged,
    ),
  );
}
