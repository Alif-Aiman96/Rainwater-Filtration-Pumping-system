<?php
// Server-Sent Events endpoint for realtime updates
header('Content-Type: text/event-stream');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Connection: keep-alive');
header('Access-Control-Allow-Origin: *');

// Ensure PHP doesn't buffer output
@ini_set('output_buffering', 'off');
@ini_set('zlib.output_compression', 0);
@ini_set('implicit_flush', 1);
ob_implicit_flush(true);
while (ob_get_level() > 0) { ob_end_flush(); }

ignore_user_abort(true);
set_time_limit(0);

require_once __DIR__ . '/../config/database.php';

$db = (new Database())->getConnection();
$lastId = 0;
$start = time();
$timeoutSeconds = 300; // keep connection ~5 minutes

function latestRow($db) {
	$stmt = $db->prepare("SELECT * FROM db_fyp6 ORDER BY id DESC LIMIT 1");
	$stmt->execute();
	return $stmt->fetch();
}

function sendEvent($data) {
	echo 'data: ' . json_encode($data) . "\n\n";
	@ob_flush();
	flush();
}

// Initial send (if any)
$row = latestRow($db);
if ($row) {
	$lastId = intval($row['id']);
    $data = [
		'success' => true,
		'data' => [
            'id'          => intval($row['id'] ?? 0),
			'ph_sensor'   => floatval($row['pH_sensor'] ?? 0),
			'ultrasonic'  => floatval($row['ultrasonic'] ?? 0),
			'humidity'    => isset($row['soil_moisture']) ? intval($row['soil_moisture']) : 0,
			'water_pump1' => $row['water_pump1'] ?? 'OFF',
			'water_pump2' => $row['water_pump2'] ?? 'OFF',
			'timestamp'   => $row['timestamp'] ?? date('Y-m-d H:i:s')
		]
	];
	sendEvent($data);
}

// Loop and push when new data appears
while (!connection_aborted() && (time() - $start) < $timeoutSeconds) {
	usleep(1000 * 500); // 500ms
	$row = latestRow($db);
	if (!$row) continue;
	$currentId = intval($row['id']);
	if ($currentId !== $lastId) {
		$lastId = $currentId;
        $data = [
			'success' => true,
			'data' => [
                'id'          => intval($row['id'] ?? 0),
				'ph_sensor'   => floatval($row['pH_sensor'] ?? 0),
				'ultrasonic'  => floatval($row['ultrasonic'] ?? 0),
				'humidity'    => isset($row['soil_moisture']) ? intval($row['soil_moisture']) : 0,
				'water_pump1' => $row['water_pump1'] ?? 'OFF',
				'water_pump2' => $row['water_pump2'] ?? 'OFF',
				'timestamp'   => $row['timestamp'] ?? date('Y-m-d H:i:s')
			]
		];
		sendEvent($data);
	}
}

// Tell client to reconnect after close
echo "event: end\n";
echo "data: {\"reconnect\":true}\n\n";
@ob_flush();
flush();
?>



