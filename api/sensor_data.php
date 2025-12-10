<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE');
header('Access-Control-Allow-Headers: Content-Type');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

require_once '../config/database.php';

class SensorData {
    private $conn;
    private $table_name = "db_fyp6";

    public function __construct($db) {
        $this->conn = $db;
    }

    // Get latest sensor data
    public function getLatestData() {
        $query = "SELECT * FROM " . $this->table_name . " ORDER BY id DESC LIMIT 1";
        $stmt = $this->conn->prepare($query);
        $stmt->execute();
        
        if($stmt->rowCount() > 0) {
            $row = $stmt->fetch();
            return array(
                "success" => true,
                "data" => array(
                    "id" => intval($row['id']),
                    "ph_sensor" => floatval($row['pH_sensor']),
                    "ultrasonic" => intval($row['ultrasonic']),
                    // output key kept as 'humidity' for frontend compatibility
                    "humidity" => isset($row['soil_moisture']) ? intval($row['soil_moisture']) : 0,
                    "water_pump1" => $row['water_pump1'] ?? 'OFF',
                    "water_pump2" => $row['water_pump2'] ?? 'OFF',
                    "timestamp" => date('Y-m-d H:i:s')
                )
            );
        } else {
            return array(
                "success" => false,
                "message" => "No data found"
            );
        }
    }

    // Get historical data for charts
    public function getHistoricalData($limit = 24) {
        $query = "SELECT * FROM " . $this->table_name . " ORDER BY id DESC LIMIT :limit";
        $stmt = $this->conn->prepare($query);
        $stmt->bindParam(':limit', $limit, PDO::PARAM_INT);
        $stmt->execute();
        
        $data = array();
        while($row = $stmt->fetch()) {
            $data[] = array(
                "id" => intval($row['id']),
                "ph_sensor" => floatval($row['pH_sensor']),
                "ultrasonic" => intval($row['ultrasonic']),
                "humidity" => isset($row['soil_moisture']) ? intval($row['soil_moisture']) : 0,
                "water_pump1" => $row['water_pump1'] ?? 'OFF',
                "water_pump2" => $row['water_pump2'] ?? 'OFF',
                "timestamp" => date('H:i', strtotime($row['timestamp'] ?? 'now'))
            );
        }
        
        return array(
            "success" => true,
            "data" => array_reverse($data) // Reverse to get chronological order
        );
    }

    // Insert new sensor data
    public function insertData($ph_sensor, $ultrasonic, $soil_moisture, $water_pump1, $water_pump2 = 'OFF') {
        $query = "INSERT INTO " . $this->table_name . " 
                  (pH_sensor, ultrasonic, soil_moisture, water_pump1, water_pump2) 
                  VALUES (:ph_sensor, :ultrasonic, :soil_moisture, :water_pump1, :water_pump2)";
        
        $stmt = $this->conn->prepare($query);
        $stmt->bindParam(':ph_sensor', $ph_sensor);
        $stmt->bindParam(':ultrasonic', $ultrasonic);
        $stmt->bindParam(':soil_moisture', $soil_moisture);
        $stmt->bindParam(':water_pump1', $water_pump1);
        $stmt->bindParam(':water_pump2', $water_pump2);
        
        if($stmt->execute()) {
            return array(
                "success" => true,
                "message" => "Data inserted successfully"
            );
        } else {
            return array(
                "success" => false,
                "message" => "Failed to insert data"
            );
        }
    }

    // Get all data
    public function getAllData() {
        $query = "SELECT * FROM " . $this->table_name . " ORDER BY id DESC";
        $stmt = $this->conn->prepare($query);
        $stmt->execute();
        
        $data = array();
        while($row = $stmt->fetch()) {
            $data[] = array(
                "id" => $row['id'],
                "ph_sensor" => floatval($row['pH_sensor']),
                "ultrasonic" => intval($row['ultrasonic']),
                "humidity" => isset($row['soil_moisture']) ? intval($row['soil_moisture']) : 0,
                "water_pump1" => $row['water_pump1'] ?? 'OFF',
                "water_pump2" => $row['water_pump2'] ?? 'OFF',
                "timestamp" => $row['timestamp'] ?? date('Y-m-d H:i:s')
            );
        }
        
        return array(
            "success" => true,
            "data" => $data
        );
    }
}

// Handle API requests
$database = new Database();
$db = $database->getConnection();
$sensorData = new SensorData($db);

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

switch($method) {
    case 'GET':
        switch($action) {
            case 'latest':
                echo json_encode($sensorData->getLatestData());
                break;
            case 'historical':
                $limit = $_GET['limit'] ?? 24;
                echo json_encode($sensorData->getHistoricalData($limit));
                break;
            case 'all':
                echo json_encode($sensorData->getAllData());
                break;
            default:
                echo json_encode($sensorData->getLatestData());
                break;
        }
        break;
        
    case 'POST':
        $input = json_decode(file_get_contents('php://input'), true);
        
        if($action === 'insert') {
            $result = $sensorData->insertData(
                $input['ph_sensor'] ?? 0,
                $input['ultrasonic'] ?? 0,
                ($input['soil_moisture'] ?? $input['humidity'] ?? 0),
                $input['water_pump1'] ?? 'OFF',
                $input['water_pump2'] ?? 'OFF'
            );
            echo json_encode($result);
        } else {
            echo json_encode(array("success" => false, "message" => "Invalid action"));
        }
        break;
        
    default:
        echo json_encode(array("success" => false, "message" => "Method not allowed"));
        break;
}
?>

