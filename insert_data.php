<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
	http_response_code(200);
	exit;
}

require_once __DIR__ . '/config/database.php';
$db = (new Database())->getConnection();

$contentType = $_SERVER['CONTENT_TYPE'] ?? '';
if (stripos($contentType, 'application/json') !== false) {
	$payload = json_decode(file_get_contents('php://input'), true) ?? [];
} else {
	$payload = $_POST;
}

// Get the data from ESP32
$pH_sensor   = isset($payload['pH_sensor']) ? floatval($payload['pH_sensor']) : 0;
$ultrasonic  = isset($payload['ultrasonic']) ? floatval($payload['ultrasonic']) : 0;
$soil        = isset($payload['soil_moisture']) ? intval($payload['soil_moisture']) : 0;
$pump1       = isset($payload['water_pump1']) ? strtoupper($payload['water_pump1']) : 'OFF';
$pump2       = isset($payload['water_pump2']) ? strtoupper($payload['water_pump2']) : 'OFF';

try {
	$sql = "INSERT INTO db_fyp6 (pH_sensor, ultrasonic, soil_moisture, water_pump1, water_pump2)
	        VALUES (:pH_sensor, :ultrasonic, :soil_moisture, :water_pump1, :water_pump2)";
	
	$stmt = $db->prepare($sql);
	$stmt->execute([
		':pH_sensor'     => $pH_sensor,
		':ultrasonic'    => $ultrasonic,
		':soil_moisture' => $soil,
		':water_pump1'   => $pump1,
		':water_pump2'   => $pump2
	]);

	echo json_encode(['success' => true, 'message' => 'Data inserted successfully']);
} catch (Exception $e) {
	echo json_encode(['success' => false, 'message' => 'Insert failed: ' . $e->getMessage()]);
}
?>


