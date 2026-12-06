// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appName => 'AgriSync';

  @override
  String get tryAgain => 'Try again';

  @override
  String get notNow => 'Not now';

  @override
  String get loading => 'Loading';

  @override
  String get chooseDate => 'Choose a date';

  @override
  String optionalField({required String label}) {
    return '$label (optional)';
  }

  @override
  String money({required String amount}) {
    return 'Rs. $amount';
  }

  @override
  String quantityWithUnit({required String quantity, required String unit}) {
    return '$quantity $unit';
  }

  @override
  String pricePerUnit({required String price, required String unit}) {
    return '$price per $unit';
  }

  @override
  String get failureConnection =>
      'Can\'t reach the server. Check your connection and try again.';

  @override
  String get failureInvalid => 'Check what you entered and try again.';

  @override
  String get failureSignedOut => 'Sign in to continue.';

  @override
  String get failureNotAllowed => 'You don\'t have access to this.';

  @override
  String get failureNotFound => 'This is no longer available.';

  @override
  String get failureConflict => 'This has changed. Check it and try again.';

  @override
  String get failureServer => 'Something went wrong. Try again.';

  @override
  String get close => 'Close';

  @override
  String get signInTitle => 'Sign in to AgriSync';

  @override
  String get emailLabel => 'Email';

  @override
  String get passwordLabel => 'Password';

  @override
  String get continueAction => 'Continue';

  @override
  String get showPassword => 'Show password';

  @override
  String get hidePassword => 'Hide password';

  @override
  String get forgotPassword => 'Forgot password?';

  @override
  String get forgotPasswordTitle => 'Forgot your password?';

  @override
  String get forgotPasswordBody =>
      'An AgriSync admin can reset it for you. Ask them, then sign in with the new password.';

  @override
  String get signOut => 'Sign out';

  @override
  String signedInAs({required String name}) {
    return 'Signed in as $name';
  }

  @override
  String get brandTagline => 'From farm to buyer, in sync';

  @override
  String brandDescription({required String audience}) {
    return 'A demand-driven agricultural supply chain platform connecting $audience in one place.';
  }

  @override
  String get brandAudience => 'growers and buyers';

  @override
  String get emailHint => 'Your email';

  @override
  String get passwordHint => 'Your password';

  @override
  String get signUpTitle => 'Sign up to AgriSync';

  @override
  String get noAccount => 'Don\'t have an account?';

  @override
  String get signUpLink => 'Sign up';

  @override
  String get haveAccount => 'Already have an account?';

  @override
  String get signInLink => 'Sign in';

  @override
  String get accountTypeQuestion => 'What best describes you?';

  @override
  String get accountBuyer => 'Buyer';

  @override
  String get accountBuyerHint => 'I want to buy produce';

  @override
  String get accountSeller => 'Seller';

  @override
  String get accountSellerHint => 'I want to sell produce';

  @override
  String get accountSupplier => 'Supplier';

  @override
  String get accountSupplierHint => 'I grow or produce goods';

  @override
  String get firstNameLabel => 'First name';

  @override
  String get lastNameLabel => 'Last name';

  @override
  String get confirmPasswordLabel => 'Confirm password';

  @override
  String get confirmPasswordHint => 'Confirm your password';

  @override
  String get agreeTo => 'I agree to the';

  @override
  String get privacyPolicy => 'Privacy Policy';

  @override
  String get privacyUnavailable =>
      'The Privacy Policy page isn\'t available yet.';

  @override
  String get chooseAccountType =>
      'Choose whether you are a buyer, seller or supplier.';

  @override
  String get agreeRequired => 'Please agree to the Privacy Policy.';
}
